// Runs the flow against a clock. It turns commands into timed speech, open questions and scene
// changes, takes input, and keeps the session record. Pure: time is passed in, and everything
// the page must do comes back as a list of effects.
//
// Effects: { type: 'voice', clips: [{ at, key, pan, spoken }] }   at = runner time in ms
//          { type: 'voice-stop' }
//          { type: 'scene', scene, changes, ms }
//          { type: 'save' }, { type: 'end', how }

import { LINES, DAYS } from './script.js';
import { buildTimeline, sunLevelAt, lineStarsAt, setStarsAt } from './timeline.js';
import { main, pauseFlow, stopFlow, crisisFlow, newContext, FOLLOW, CAP, NOT_WOODS, FLASHBACK } from './flow.js';
import { HARD, safeSide } from './config.js';

const PAUSE_WORDS = ['pause', 'wait', 'slow down', 'too much'];
const CRISIS_WORDS = ['kill myself', 'suicide', 'end my life', 'hurt myself', 'harm myself', 'want to die', 'don’t want to live', "don't want to live"];
const FLASHBACK_WORDS = ['happening again', 'it’s happening', "it's happening"];
const NUMBER_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, to: 2, too: 2, for: 4, ate: 8 };

export const START_SCENE = {
  place: 'edge', tod: 'dawn', visor: 'clear', walk: false, pace: 1, soft: false, path: false, sun: false, birds: false,
  steps: false, notWoods: false, prop: null, clearing: null, skyStars: false, stars2: 'off', card: null, quiet: false,
};

export function createRunner({ config, now = 0, clipSeconds = null, flow = main, context = {}, date = null }) {
  const cfg = config;
  const c = newContext(cfg, context);
  const t0 = now;
  const effects = [];
  const scene = { ...START_SCENE };
  const rec = {
    v: 'mars-0.5', startedAt: date || null, start: cfg.start, speech: cfg.speech, sensors: false,
    numbers: [], first: null, last: null, laps: 0, restSets: 0, storySets: 0, storyChosen: false,
    distress: [], events: [], pauses: 0, followed: false, grounded: false, ended: null, minutes: null,
    about: null, path: null, followUp: { nextDay: null, oneWeek: null },
  };
  const stack = [];           // frames: { gen, cmd, t0, tl, kind }
  let section = 'welcome';
  let ended = false;
  let frozenAt = null;        // headset off or menu open
  let savedScene = null;      // what to return to after a pause
  let lastNow = now;
  let setHint = false;        // S6 said in this set

  const secs = (t) => Math.round((t - t0) / 100) / 10;
  const emit = (e) => effects.push(e);
  const top = () => stack[stack.length - 1];
  const vars = () => ({ name: c.name, first: c.first, last: c.last, age: c.age, activity: c.activity, day: DAYS[new Date(date || Date.now()).getDay()] });

  function applyScene(changes, t) {
    const ms = changes.ms;
    const delta = {};
    for (const [k, v] of Object.entries(changes)) {
      if (k === 't' || k === 'ms' || v === undefined) continue;
      scene[k] = v;
      delta[k] = v;
    }
    emit({ type: 'scene', scene: { ...scene }, changes: delta, ms: ms === undefined ? null : ms, at: t });
  }

  function note(n, t) {
    const { t: _t, type, ...data } = n;
    if (type === 'number') {
      rec.numbers.push({ t: secs(t), section, n: data.n, line: data.line });
      if (rec.first === null) rec.first = data.n;
      rec.last = data.n;
      return;
    }
    if (type === 'distress') rec.distress.push({ t: secs(t), during: data.during, n: data.n, settledAfter: null });
    if (type === 'settled') { const d = rec.distress[rec.distress.length - 1]; if (d) d.settledAfter = Math.round((secs(t) - d.t) * 10) / 10; }
    if (type === 'lap') rec.laps = data.laps;
    if (type === 'set') { if (data.kind === 'rest') rec.restSets = data.sets; else rec.storySets = data.sets; }
    if (type === 'story-chosen') rec.storyChosen = true;
    if (type === 'pause') rec.pauses += 1;
    if (type === 'follow') rec.followed = true;
    if (type === 'grounded') rec.grounded = true;
    if (type === 'about') rec.about = data;
    if (type === 'path') rec.path = data.path;
    rec.events.push({ t: secs(t), section, type, ...data });
  }

  function lineTimeline(cmd) {
    const parts = LINES[cmd.line];
    if (!parts) throw new Error('unknown line ' + cmd.line);
    return buildTimeline(parts, vars(), clipSeconds);
  }

  function speak(frame, t) {
    frame.tl = lineTimeline(frame.cmd);
    frame.said = frame.cmd.line;
    if (cfg.voice !== false) emit({ type: 'voice', line: frame.cmd.line, clips: frame.tl.clips.map((k) => ({ at: t + k.t * 1000, key: k.key, pan: k.pan, spoken: k.spoken })) });
    rec.events.push({ t: secs(t), section, type: 'line', line: frame.cmd.line });
  }

  /** Start a command. Returns true when it takes time (the frame now waits on it). */
  function begin(frame, cmd, t) {
    frame.cmd = cmd;
    frame.t0 = t;
    frame.tl = null;
    frame.answer = undefined;
    frame.openAt = null;
    switch (cmd.t) {
      case 'scene': applyScene(cmd, t); return false;
      case 'mark': section = cmd.section; rec.events.push({ t: secs(t), section, type: 'section' }); return false;
      case 'note': note(cmd, t); return false;
      case 'say': speak(frame, t); return true;
      case 'ask':
        speak(frame, t);
        frame.sel = 0;
        frame.value = cmd.kind === 'number' ? Math.min(10, Math.max(1, cmd.start || 5)) : cmd.kind === 'age' ? cmd.start || 35 : null;
        if (cmd.early) frame.openAt = t;
        return true;
      case 'wait': case 'until': return true;
      case 'stars':
        setHint = false;
        frame.side = safeSide(cmd.kind === 'story' ? cfg.storySideSeconds : cfg.restSideSeconds);
        frame.passes = Math.min(HARD.passesMax, cfg.passes);
        frame.lead = 1.2;
        applyScene({ stars2: 'set' }, t);
        return true;
      case 'pause': return true;   // handled in step()
      case 'stop': return true;
      default: throw new Error('unknown command ' + cmd.t);
    }
  }

  function finish(how, t) {
    if (ended) return;
    ended = true;
    rec.ended = how || c.ended || 'finished';
    rec.minutes = Math.round(secs(t) / 6) / 10;
    rec.first = c.first;
    rec.last = c.last;
    rec.laps = c.laps;
    emit({ type: 'voice-stop', soft: true });
    emit({ type: 'save' });
    emit({ type: 'end', how: rec.ended });
  }

  /** Feed a value (or a thrown signal) to the top flow and run until something takes time. */
  function advance(value, t, thrown) {
    let v = value;
    let err = thrown;
    for (let guard = 0; guard < 500; guard++) {
      const frame = top();
      if (!frame) { finish(null, t); return; }
      let r;
      try {
        r = err ? frame.gen.throw(err) : frame.gen.next(v);
      } catch (e) {
        if (e === FOLLOW || e === CAP || e === NOT_WOODS || e === FLASHBACK) {
          // a signal that this flow does not handle: hand it to the flow underneath
          stack.pop();
          if (frame.kind === 'pause') restoreScene(t);
          if (!top()) { finish(null, t); return; }
          err = e; v = undefined;
          continue;
        }
        throw e;
      }
      err = null;
      if (r.done) {
        stack.pop();
        if (frame.kind === 'pause') {
          if (r.value === 'stop') { startStop(t); return; }
          restoreScene(t);
          const under = top();
          if (!under) { finish(null, t); return; }
          if (under.resume === 'next') { under.resume = null; v = undefined; continue; }
          if (begin(under, under.cmd, t)) return;   // start the interrupted command again
          v = undefined;
          continue;
        }
        if (!top()) { finish(null, t); return; }
        v = r.value;
        continue;
      }
      // time is up: at a boundary between commands, send the session to the walk back
      if (frame.kind === 'main' && !c.ending && !c.holdOpen && !c.capped && t - t0 > cfg.sessionMinutes * 60000 && r.value.t !== 'scene' && r.value.t !== 'note' && r.value.t !== 'mark') {
        rec.events.push({ t: secs(t), section, type: 'time-cap' });
        err = CAP; v = undefined;
        continue;
      }
      const cmd = r.value;
      if (begin(frame, cmd, t)) {
        if (cmd.t === 'pause') { frame.resume = 'next'; startPause(t); return; }
        if (cmd.t === 'stop') { startStop(t); return; }
        return;
      }
      v = undefined;
    }
    throw new Error('flow did not settle');
  }

  function restoreScene(t) {
    if (!savedScene) return;
    const back = savedScene;
    savedScene = null;
    applyScene({ ...back, quiet: false, ms: 5000 }, t);   // visuals fade back in over 5 seconds
  }

  function startPause(t) {
    const f = top();
    if (f && (f.kind === 'pause' || f.kind === 'stop' || f.kind === 'crisis')) return false;
    emit({ type: 'voice-stop' });
    if (!savedScene) savedScene = { ...scene };
    stack.push({ gen: pauseFlow(c), kind: 'pause' });
    advance(undefined, t);
    return true;
  }

  function startStop(t) {
    const f = top();
    if (f && (f.kind === 'stop' || f.kind === 'crisis')) return false;
    emit({ type: 'voice-stop' });
    savedScene = null;
    stack.length = 0;
    stack.push({ gen: stopFlow(c), kind: 'stop' });
    advance(undefined, t);
    return true;
  }

  function startCrisis(t) {
    emit({ type: 'voice-stop' });
    savedScene = null;
    stack.length = 0;
    stack.push({ gen: crisisFlow(c), kind: 'crisis' });
    advance(undefined, t);
  }

  function signal(sig, t) {
    emit({ type: 'voice-stop' });
    advance(undefined, t, sig);
  }

  function askOpen(frame, t) {
    return frame && frame.cmd && frame.cmd.t === 'ask' && frame.openAt !== null && t >= frame.openAt;
  }

  function answer(frame, value, t, how) {
    rec.events.push({ t: secs(t), section, type: 'answer', line: frame.cmd.under || frame.cmd.line, value, how });
    if (frame.cmd.early) emit({ type: 'voice-stop' });
    advance(value, t);
  }

  function tick(t) {
    lastNow = t;
    if (ended || frozenAt !== null) return drain();
    for (let guard = 0; guard < 50; guard++) {
      const frame = top();
      if (!frame || !frame.cmd) break;
      const cmd = frame.cmd;
      const el = (t - frame.t0) / 1000;
      if (cmd.t === 'say') { if (el >= frame.tl.length) { advance(undefined, t); continue; } break; }
      if (cmd.t === 'wait') { if (el >= cmd.secs) { advance(undefined, t); continue; } break; }
      if (cmd.t === 'until') { if (el >= cmd.max) { advance(null, t); continue; } break; }
      if (cmd.t === 'stars') {
        if (el >= frame.lead + frame.passes * 2 * frame.side + 0.8) { applyScene({ stars2: 'dim' }, t); advance(undefined, t); continue; }
        break;
      }
      if (cmd.t === 'ask') {
        if (frame.openAt === null && el >= frame.tl.length) frame.openAt = t;
        const waited = frame.openAt === null ? 0 : (t - Math.max(frame.openAt, frame.t0 + frame.tl.length * 1000)) / 1000;
        if (frame.openAt !== null && el >= frame.tl.length && waited >= cmd.timeout) {
          rec.events.push({ t: secs(t), section, type: 'no-answer', line: cmd.under || cmd.line });
          advance(null, t);
          continue;
        }
        break;
      }
      break;
    }
    return drain();
  }

  function drain() {
    const out = effects.slice();
    effects.length = 0;
    return out;
  }

  function matchSpeech(frame, text) {
    const cmd = frame.cmd;
    const has = (w) => text.includes(w);
    if (cmd.kind === 'yesno') {
      if (/\b(yes|yeah|yep|sure|okay|i am|i do)\b/.test(text)) return 'yes';
      if (/\b(no|nope|not)\b/.test(text)) return 'no';
    }
    if (cmd.kind === 'number') {
      const d = text.match(/\b(10|[1-9])\b/);
      if (d) return Number(d[1]);
      for (const w of text.split(/\s+/)) if (NUMBER_WORDS[w]) return NUMBER_WORDS[w];
    }
    if (cmd.kind === 'age') {
      const d = text.match(/\b(\d{2})\b/);
      if (d && Number(d[1]) >= 18) return Number(d[1]);
    }
    if (cmd.kind === 'name') {
      const m = text.replace(/^(my name is|i am|i’m|i'm|it’s|it's|call me)\s+/, '').trim().split(/\s+/)[0];
      if (m) return m.charAt(0).toUpperCase() + m.slice(1, 24);
    }
    if (cmd.kind === 'choice') {
      let best = null;
      let bestLen = 0;
      for (const o of cmd.options) for (const w of o.words || []) if (has(w) && w.length > bestLen) { best = o.id; bestLen = w.length; }
      if (best) return best;
    }
    if (cmd.kind === 'ack' && text.trim()) return 'ok';
    return undefined;
  }

  /**
   * kinds: 'primary' (trigger), 'secondary' (grip), 'nod', 'shake', 'stickX' ±1, 'stickY' ±1,
   *        'pause', 'stop', 'notWoods', 'arrived', 'headTurn', 'speech' (text), 'answer' (a value, for tests and the preview)
   */
  function input(kind, value, t = lastNow) {
    lastNow = t;
    if (ended) return false;
    if (frozenAt !== null) return false;
    const frame = top();
    if (kind === 'pause') return startPause(t);
    if (kind === 'stop') return startStop(t);
    if (kind === 'notWoods') {
      if (!scene.notWoods || !frame || frame.kind !== 'main') return false;
      signal(NOT_WOODS, t);
      return true;
    }
    if (kind === 'arrived') {
      if (frame && frame.cmd && frame.cmd.t === 'until' && frame.cmd.event === 'arrived') { advance('arrived', t); return true; }
      return false;
    }
    if (kind === 'headTurn') {
      if (!frame || !frame.cmd || frame.cmd.t !== 'stars' || frame.cmd.kind !== 'rest' || setHint) return false;
      setHint = true;
      const tl = buildTimeline(LINES.S6, vars(), clipSeconds);
      if (cfg.voice !== false) emit({ type: 'voice', line: 'S6', clips: tl.clips.map((k) => ({ at: t + k.t * 1000, key: k.key, pan: 0, spoken: k.spoken })) });
      rec.events.push({ t: secs(t), section, type: 'line', line: 'S6' });
      return true;
    }
    if (kind === 'speech') {
      const text = String(value || '').toLowerCase().replace(/[.,!?]/g, ' ').replace(/\s+/g, ' ').trim();
      if (!text) return false;
      rec.events.push({ t: secs(t), section, type: 'heard', words: text.split(' ').length });   // the words themselves are not kept
      if (CRISIS_WORDS.some((w) => text.includes(w))) { startCrisis(t); return true; }
      if (FLASHBACK_WORDS.some((w) => text.includes(w)) && frame && frame.kind === 'main') { signal(FLASHBACK, t); return true; }
      if (askOpen(frame, t)) {
        const a = matchSpeech(frame, text);
        if (a !== undefined) { answer(frame, a, t, 'speech'); return true; }
      }
      if (/\bstop\b/.test(text)) return startStop(t);
      if (PAUSE_WORDS.some((w) => text.includes(w))) return startPause(t);
      if (scene.notWoods && frame && frame.kind === 'main' && /(dizzy|don’t feel right|don't feel right|not the woods|feel sick)/.test(text)) { signal(NOT_WOODS, t); return true; }
      if (/\b(lost|can’t see|can't see)\b/.test(text) && frame && frame.cmd && frame.cmd.t === 'stars') {
        const tl = buildTimeline(LINES.S7, vars(), clipSeconds);
        emit({ type: 'voice', line: 'S7', clips: tl.clips.map((k) => ({ at: t + k.t * 1000, key: k.key, pan: 0, spoken: k.spoken })) });
        frame.t0 = t + tl.length * 1000;   // start the set again from the left star
        return true;
      }
      return false;
    }
    if (!askOpen(frame, t)) return false;
    const cmd = frame.cmd;
    if (kind === 'answer') { answer(frame, value, t, 'direct'); return true; }
    if (cmd.kind === 'yesno') {
      if (kind === 'primary' || kind === 'nod') { answer(frame, 'yes', t, kind); return true; }
      if (kind === 'secondary' || kind === 'shake') { answer(frame, 'no', t, kind); return true; }
      return false;
    }
    if (cmd.kind === 'choice') {
      const n = cmd.options.length;
      if (kind === 'stickX' || kind === 'stickY') { frame.sel = (frame.sel + (value > 0 ? 1 : -1) + n) % n; return true; }
      if (kind === 'primary') { answer(frame, cmd.options[frame.sel].id, t, 'primary'); return true; }
      if (kind === 'nod' || kind === 'shake') {
        const want = kind === 'nod' ? 'yes' : 'no';
        const o = cmd.options.find((x) => x.nod === want);
        if (o) { answer(frame, o.id, t, kind); return true; }
      }
      return false;
    }
    if (cmd.kind === 'number') {
      if (kind === 'stickX') { frame.value = Math.min(10, Math.max(1, frame.value + (value > 0 ? 1 : -1))); return true; }
      if (kind === 'stickY') { frame.value = Math.min(10, Math.max(1, frame.value + (value > 0 ? -1 : 1))); return true; }
      if (kind === 'primary') { answer(frame, frame.value, t, 'primary'); return true; }
      return false;
    }
    if (cmd.kind === 'age') {
      if (kind === 'stickX') { frame.value = Math.min(99, Math.max(18, frame.value + (value > 0 ? 1 : -1))); return true; }
      if (kind === 'stickY') { frame.value = Math.min(99, Math.max(18, frame.value + (value > 0 ? -10 : 10))); return true; }
      if (kind === 'primary') { answer(frame, frame.value, t, 'primary'); return true; }
      return false;
    }
    if (cmd.kind === 'ack') {
      if (kind === 'primary' || kind === 'nod') { answer(frame, 'ok', t, kind); return true; }
      return false;
    }
    return false;
  }

  /** Headset taken off, or the system menu opened: everything waits. */
  function freeze(t) {
    if (ended || frozenAt !== null) return;
    frozenAt = t;
    emit({ type: 'voice-stop' });
    rec.events.push({ t: secs(t), section, type: 'away' });
  }

  /** Back again. After a long absence the session ends; otherwise it resumes through the pause question. */
  function unfreeze(t) {
    if (ended || frozenAt === null) return;
    const away = t - frozenAt;
    frozenAt = null;
    rec.events.push({ t: secs(t), section, type: 'back', awaySeconds: Math.round(away / 1000) });
    if (away > HARD.hiddenMinutesMax * 60000) { c.ended = 'headset-off'; finish('headset-off', t); return; }
    const f = top();
    if (f && (f.kind === 'stop' || f.kind === 'crisis' || f.kind === 'pause')) { if (f.cmd) begin(f, f.cmd, t); return; }
    startPause(t);
  }

  /** What to draw right now. */
  function view(t) {
    const frame = top();
    const out = {
      section, ended, frozen: frozenAt !== null, kind: frame ? frame.kind : null, scene,
      bubble: null, sun: null, stars: { L: 0, R: 0, set: false }, name: c.name, minutes: (t - t0) / 60000,
    };
    if (!frame || !frame.cmd) return out;
    const cmd = frame.cmd;
    const el = (t - frame.t0) / 1000;
    if (cmd.t === 'say' || cmd.t === 'ask') {
      const tl = frame.tl;
      let text = '';
      for (const cap of tl.captions) if (el >= cap.t - 0.05) text = cap.text;
      const speaking = el < tl.length;
      out.sun = sunLevelAt(tl, el);
      const st = lineStarsAt(tl, el);
      out.stars.L = st.L; out.stars.R = st.R; out.stars.line = tl.stars.length > 0;
      // the bubble rests during long silences so the view is clear
      const lastClipEnd = tl.clips.reduce((m, k) => (k.t <= el ? Math.max(m, k.t + k.d) : m), 0);
      const quiet = cmd.t === 'say' && el - lastClipEnd > 2.5;
      out.bubble = { text, line: cmd.line, speaking, visible: !quiet };
      if (cmd.t === 'ask') {
        const open = frame.openAt !== null && t >= frame.openAt;
        const under = cmd.under ? LINES[cmd.under] : null;
        out.bubble.ask = {
          kind: cmd.kind, open, options: cmd.options || null, sel: frame.sel, value: frame.value,
          under: under ? buildTimeline(under, vars(), clipSeconds).captions.slice(-1)[0].text : null,
        };
        out.bubble.visible = true;
      }
    } else if (cmd.t === 'stars') {
      const st = setStarsAt(el - frame.lead, frame.passes, frame.side);
      out.stars = { L: st.L, R: st.R, set: true, pass: st.pass, passes: frame.passes, kind: cmd.kind };
    }
    return out;
  }

  stack.push({ gen: flow(c), kind: 'main' });
  advance(undefined, now);

  return {
    tick, input, view, freeze, unfreeze,
    end(how, t = lastNow) { finish(how, t); return drain(); },
    get record() { return rec; },
    get context() { return c; },
    get ended() { return ended; },
    get scene() { return scene; },
    get section() { return section; },
    get current() { const f = top(); return f && f.cmd ? { ...f.cmd, kind2: f.kind } : null; },
  };
}
