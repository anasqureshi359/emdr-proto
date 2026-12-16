// One test (or more) for every stop rule in the design spec, plus an exhaustive
// check that no trigger, from any state, can lead back into the scene.
// Run with: npm test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSession, S, EXERCISE_STATES, STIM_STATES, CHECKIN_STATES, TERMINAL_SCREENS, GROUNDING_STEPS, REORIENT_STEPS } from '../src/core/machine.js';
import { HARD, DEFAULTS, effectiveSet, normalizeConfig } from '../src/core/config.js';
import { SCRIPT, LINES, LINE_IDS } from '../src/core/scripts.js';

const T0 = Date.parse('2026-12-16T15:00:00Z');

/** Drives a session the way the app would, with a fake clock. */
class Driver {
  constructor(opts = {}) {
    this.t = opts.now || T0;
    this.s = createSession({ config: opts.config || {}, now: this.t, profile: opts.profile || 'testing', setsLocked: opts.setsLocked });
    this.visited = [this.s.state];
    this.effects = [];
  }
  send(type, extra = {}) {
    this.s.dispatch({ type, now: this.t, ...extra });
    this.effects.push(...this.s.drainEffects());
    if (this.visited[this.visited.length - 1] !== this.s.state) this.visited.push(this.s.state);
  }
  /** Let time pass, ticking every 100 ms as the app's frame loop would. */
  wait(ms) {
    const end = this.t + ms;
    while (this.t < end) {
      this.t = Math.min(end, this.t + 100);
      this.send('tick');
    }
  }
  /** Wait out the hold on a check-in rating, as a user reading it would. */
  ready() { while (this.s.screen(this.t).locked) this.wait(100); }
  yes() { this.ready(); this.send('primary'); }
  no() { this.ready(); this.send('secondary'); }
  rate(v) {
    this.ready();
    this.send('move', { dir: 1 }); // from "nothing chosen" to 5
    const cur = () => this.s.screen(this.t).value;
    while (cur() < v) this.send('move', { dir: 1 });
    while (cur() > v) this.send('move', { dir: -1 });
    this.send('primary');
  }
  choose(i) {
    this.send('move', { dir: 1 }); // selects the first option
    for (let k = 0; k < i; k++) this.send('move', { dir: 1 });
    this.send('primary');
  }
  /** Wait out the minimum reading time, then continue. */
  next() { this.wait(this.s.config.minDwellMs + 100); this.send('primary'); }
  get state() { return this.s.state; }
  get rec() { return this.s.record; }

  /** Welcome and the two start ratings; ends as the scene starts to fade in. */
  checkin(distress = 3, calm = 5) {
    this.next();
    this.rate(distress);
    this.rate(calm);
    assert.equal(this.state, S.SCENE_IN);
  }
  /** Wait until the current timed step has ended. */
  through(state) { let n = 0; while (this.state === state && ++n < 5000) this.wait(100); }
  roundDone() { this.through(S.ROUND); }
  setDone() { this.through(S.SET_REST); this.through(S.SET); }
  toBreathing(distress = 3) { this.checkin(distress); this.through(S.SCENE_IN); assert.equal(this.state, S.BREATHE); }
  toCalm(distress = 3) { this.toBreathing(distress); this.through(S.BREATHE); assert.equal(this.state, S.CP_INVITE); }
  /** Up to the first set (or the first cue-word round, when sets are off). */
  toRound(distress = 3) {
    this.toCalm(distress);
    this.next();
    this.through(S.CP_SENSE);
    assert.equal(this.state, S.CP_CUE);
    this.next();
    assert.ok(this.state === S.ROUND || this.state === S.SET);
  }
  toRoundCheck() {
    this.toRound();
    this.roundDone();
    this.setDone();
    assert.equal(this.state, S.ROUND_CHECK);
  }
  /** Answer the three rounds (0 calmer, 1 same, 2 worse), ending after the third check. */
  rounds(answers = [1, 1, 1]) {
    this.toRoundCheck();
    answers.forEach((a, i) => {
      this.choose(a);
      if (i < answers.length - 1) { this.roundDone(); this.setDone(); assert.equal(this.state, S.ROUND_CHECK); }
    });
  }
  /** The whole session answered "same", up to the first closing step in the real room. */
  toReorient(distress = 3) {
    this.toRound(distress);
    let guard = 0;
    while (this.state !== S.TO_ROOM && ++guard < 3000) {
      const sc = this.s.screen(this.t);
      if (sc.kind === 'timed') this.wait(500);
      else if (sc.kind === 'choice') this.choose(1);
      else this.next();
    }
    this.wait(this.s.config.toRoomFadeMs + 100);
    assert.equal(this.state, S.REORIENT);
  }
  /** Answer everything in the calmest way until the session ends. */
  finish({ closingDistress = 1, real = true } = {}) {
    let guard = 0;
    while (this.state !== S.ENDED) {
      if (++guard > 4000) throw new Error('session did not end; stuck in ' + this.state);
      const sc = this.s.screen(this.t);
      if (sc.kind === 'timed') this.wait(1000);
      else if (sc.kind === 'rating') this.rate(this.state === S.CLOSE_DISTRESS || this.state === S.START_DISTRESS ? closingDistress : 6);
      else if (sc.kind === 'choice') this.choose(1);
      else if (this.state === S.REAL_OR_TEST) { if (real) this.yes(); else this.no(); }
      else if (sc.kind === 'yesno') this.no();
      else this.next();
    }
  }
}

const enteredExerciseAfter = (d, index) => d.visited.slice(index).some((s) => EXERCISE_STATES.has(s));
const triggers = (d) => d.rec.flags.map((f) => f.trigger);
const stims = (d) => d.effects.filter((e) => e.type === 'stim');
const stimIsOff = (d) => { const x = stims(d); return d.s.stimulus() === null && (x.length === 0 || x[x.length - 1].on === false); };
const LOCKED = { config: { sets: { enabled: false } } }; // cue-word rounds instead of sets

/* ---------------------------------------------------------------- the guided session */

test('one guided session: welcome, two ratings, breathing, calm place, three sets, closure, before and after', () => {
  const d = new Driver();
  assert.equal(d.state, S.WELCOME);
  assert.equal(d.s.screen(d.t).sceneVisible, false, 'the session starts in the real room');
  d.finish();
  assert.deepEqual(d.visited, [
    S.WELCOME, S.START_DISTRESS, S.START_CALM, S.SCENE_IN, S.BREATHE, S.CP_INVITE, S.CP_SENSE, S.CP_CUE,
    S.SET, S.ROUND_CHECK, S.SET_REST, S.SET, S.ROUND_CHECK, S.SET_REST, S.SET, S.ROUND_CHECK,
    S.CP_ANNOY, S.ROUND, S.ROUND_CHECK, S.CP_END, S.TO_ROOM, S.REORIENT, S.CLOSE_DISTRESS, S.CLOSE_CALM,
    S.RESULT, S.BODY, S.DONE, S.ENDED,
  ]);
  assert.equal(d.rec.route, 'full');
  assert.equal(d.rec.exercise, 'session');
  assert.equal(d.rec.completed, true);
  assert.deepEqual(d.rec.rounds.map((r) => r.kind), ['breathing', 'set', 'set', 'set', 'annoyance']);
  assert.equal(d.rec.setsRun, 3);
  assert.deepEqual(d.rec.flags, []);
  assert.equal(d.rec.real, null);
  assert.deepEqual(d.rec.baseline, { distress: 1, calm: 6 });
  assert.deepEqual(d.rec.closing, { distress: 1, calm: 6 });
  assert.ok(d.effects.some((e) => e.type === 'save'));
  assert.equal(d.effects[d.effects.length - 1].type, 'end');
  assert.ok(d.t - T0 < DEFAULTS.sessionMinutes * 60000, 'the session fits inside its cap');
});

test('check-in asks only how the user feels right now: no screening questions, and no menu', () => {
  for (const gone of ['checkin.crisis', 'checkin.unreal', 'checkin.unwell', 'crisis-card', 'not-today', 'menu', 'bench.intro']) {
    assert.ok(!Object.values(S).includes(gone), gone + ' is still a state');
  }
  const d = new Driver();
  assert.deepEqual(d.effects, [], 'no scene loads before check-in is done');
  d.next();
  assert.equal(d.s.screen(d.t).title, SCRIPT.start.distress);
  assert.equal(d.s.screen(d.t).kind, 'rating');
  d.rate(4);
  assert.equal(d.s.screen(d.t).title, SCRIPT.start.calm);
  d.rate(6);
  assert.equal(d.state, S.SCENE_IN);
  assert.deepEqual(d.effects[0], { type: 'fade', to: 1, ms: d.s.config.sceneFadeInMs });
  assert.deepEqual(d.rec.checkin, { distress: 4, calm: 6 });
  assert.deepEqual(d.rec.baseline, { distress: 4, calm: 6 });
});

test('a high start rating does not divert the session: it always runs in full', () => {
  for (const distress of [7, 9, 10]) {
    const d = new Driver();
    d.checkin(distress, 0);
    assert.equal(d.state, S.SCENE_IN);
    d.finish({ closingDistress: distress });
    assert.equal(d.rec.route, 'full');
    assert.equal(d.rec.setsRun, 3);
    assert.deepEqual(triggers(d), ['closing-distress'], 'a high closing rating is still flagged');
  }
});

/* ---------------------------------------------------------------- check-in hold */

test('a start rating cannot be confirmed until it has been up for 2 seconds', () => {
  const d = new Driver();
  d.next();
  assert.equal(d.s.config.checkinHoldMs, 2000);
  d.send('move', { dir: 1 }); // choosing a number is allowed during the hold
  d.send('primary');
  assert.equal(d.state, S.START_DISTRESS, 'confirming in the first instant is ignored');
  d.wait(1900);
  d.send('primary');
  assert.equal(d.state, S.START_DISTRESS, 'still ignored at 1.9 s');
  assert.equal(d.s.screen(d.t).value, 5, 'the chosen number is kept');
  assert.deepEqual(d.rec.checkin, {});
  d.wait(100);
  d.send('primary');
  assert.equal(d.state, S.START_CALM, 'accepted at 2.0 s');
  d.send('move', { dir: 1 });
  d.send('primary');
  assert.equal(d.state, S.START_CALM, 'the second rating has its own hold');
  d.wait(2000);
  d.send('primary');
  assert.equal(d.state, S.SCENE_IN);
  for (const x of d.rec.steps.filter((s) => s.state.startsWith('start.'))) assert.ok(x.ms >= 2000, `${x.state} was up for ${x.ms} ms`);
});

test('the grounding button works at once during check-in', () => {
  for (const reach of [() => {}, (d) => d.next(), (d) => { d.next(); d.rate(3); }]) {
    const d = new Driver();
    reach(d);
    assert.ok(CHECKIN_STATES.has(d.state));
    d.send('grounding');
    assert.equal(d.state, S.GROUND, 'no scene to fade: straight to grounding');
    assert.deepEqual(triggers(d), ['grounding-button']);
    assert.equal(d.rec.route, 'grounding-only');
    const mark = d.visited.length;
    d.finish();
    assert.ok(!enteredExerciseAfter(d, mark));
    assert.ok(!d.effects.some((e) => e.type === 'fade'), 'the scene never loaded');
  }
});

test('time spent paused does not count toward the hold', () => {
  const d = new Driver();
  d.next();
  d.send('move', { dir: 1 });
  d.wait(1000);
  d.send('visibility', { state: 'visible-blurred' });
  d.wait(5000);
  d.send('visibility', { state: 'visible' });
  d.send('primary');
  assert.equal(d.state, S.START_DISTRESS, 'only 1 second of reading time has passed');
  d.wait(1000);
  d.send('primary');
  assert.equal(d.state, S.START_CALM);
});

test('headset taken off during check-in: check-in starts again from the welcome', () => {
  const d = new Driver();
  d.next();
  d.rate(4);
  d.send('visibility', { state: 'hidden' });
  d.wait(4000);
  d.send('visibility', { state: 'visible' });
  assert.equal(d.state, S.WELCOME);
  assert.deepEqual(d.rec.checkin, {});
  assert.deepEqual(d.rec.baseline, {});
  assert.deepEqual(d.rec.flags, []);
  d.checkin(2, 7);
  assert.deepEqual(d.rec.baseline, { distress: 2, calm: 7 });
});

test('a held rating shows that it is held and when it opens', () => {
  const d = new Driver();
  d.next();
  let sc = d.s.screen(d.t);
  assert.equal(sc.locked, true);
  assert.equal(sc.canContinue, false);
  assert.ok(sc.progress >= 0 && sc.progress < 1);
  assert.equal(sc.showGroundingHint, true);
  d.send('move', { dir: 1 });
  assert.doesNotMatch(d.s.screen(d.t).hint, /confirm/, 'no "confirm" hint while the rating is held');
  d.wait(2000);
  sc = d.s.screen(d.t);
  assert.equal(sc.locked, false);
  assert.equal(sc.progress, null);
  assert.match(sc.hint, /Trigger = confirm/);
});

test('ratings after check-in are not held', () => {
  const d = new Driver();
  d.toReorient();
  for (let i = 0; i < REORIENT_STEPS.length; i++) d.next();
  assert.equal(d.state, S.CLOSE_DISTRESS);
  assert.equal(d.s.screen(d.t).locked, false);
  d.send('move', { dir: 1 });
  d.send('primary');
  assert.equal(d.state, S.CLOSE_CALM);
});

test('a rating or a choice cannot be confirmed before something is chosen', () => {
  const d = new Driver();
  d.next();
  d.wait(3000);
  d.send('primary');
  assert.equal(d.state, S.START_DISTRESS);
  d.send('move', { dir: -1 });
  assert.equal(d.s.screen(d.t).value, 5, 'the first move lands on the midpoint');
  for (let i = 0; i < 20; i++) d.send('move', { dir: 1 });
  assert.equal(d.s.screen(d.t).value, 10);
  for (let i = 0; i < 30; i++) d.send('move', { dir: -1 });
  assert.equal(d.s.screen(d.t).value, 0);
  const e = new Driver();
  e.toRoundCheck();
  e.send('primary');
  assert.equal(e.state, S.ROUND_CHECK);
  assert.equal(e.rec.rounds[e.rec.rounds.length - 1].answer, undefined);
});

/* ---------------------------------------------------------------- paced breathing */

test('paced breathing: 2 minutes of 4 seconds in and 6 out, then calm place', () => {
  const d = new Driver();
  d.toBreathing();
  const t0 = d.t;
  const titles = [];
  let breaths = 0;
  let prevPhase = null;
  while (d.state === S.BREATHE) {
    const v = d.s.visual(d.t);
    assert.equal(v.kind, 'breath');
    assert.ok(v.level >= 0 && v.level <= 1);
    const within = (d.t - t0) % 10000;
    assert.equal(v.phase, within < 4000 ? 'in' : 'out', 'at ' + within + ' ms into a breath');
    if (v.phase === 'in' && prevPhase !== 'in') breaths += 1;
    prevPhase = v.phase;
    const sc = d.s.screen(d.t);
    assert.equal(sc.title, v.phase === 'in' ? 'Breathe in' : 'Breathe out');
    assert.equal(sc.layout, 'low', 'the panel sits below the light');
    if (titles[titles.length - 1] !== sc.title) titles.push(sc.title);
    d.wait(100);
  }
  assert.equal(d.t - t0, 120000);
  assert.equal(breaths, 12);
  assert.equal(titles.length, 24);
  assert.equal(d.state, S.CP_INVITE, 'no question between breathing and calm place');
  assert.equal(stims(d).length, 0, 'breathing never touches the bilateral engine');
});

test('the breathing light is fullest at the end of the in-breath and empty at the end of the out-breath', () => {
  const d = new Driver();
  d.toBreathing();
  const t0 = d.t;
  const level = (ms) => d.s.visual(t0 + ms).level;
  assert.ok(level(0) < 0.01);
  assert.ok(level(2000) > 0.45 && level(2000) < 0.55);
  assert.ok(level(4000) > 0.99);
  assert.ok(level(7000) > 0.45 && level(7000) < 0.55);
  assert.ok(level(9990) < 0.01);
  assert.ok(level(14000) > 0.99, 'the second breath repeats the first');
});

/* ---------------------------------------------------------------- calm place */

test('calm place: invite, four sense prompts of 10 seconds, then the cue word', () => {
  const d = new Driver({ config: { cueWord: 'harbour' } });
  d.toCalm();
  d.next();
  const prompts = [];
  const t0 = d.t;
  while (d.state === S.CP_SENSE) { const sc = d.s.screen(d.t); if (prompts[prompts.length - 1] !== sc.title) prompts.push(sc.title); d.wait(100); }
  assert.deepEqual(prompts, SCRIPT.calmPlace.sense);
  assert.equal(d.t - t0, 40000);
  assert.equal(d.state, S.CP_CUE);
  assert.match(d.s.screen(d.t).title, /"harbour"/);
});

test('with sets locked or switched off, the three rounds use the cue word and the engine stays off', () => {
  for (const opts of [LOCKED, { setsLocked: true }]) {
    const d = new Driver({ ...opts, config: { ...(opts.config || {}), cueWord: 'harbour' } });
    assert.equal(d.s.setsInCalmPlace, false);
    d.toRound();
    for (let n = 1; n <= 3; n++) {
      assert.equal(d.state, S.ROUND, 'round ' + n + ' uses the cue word');
      assert.match(d.s.screen(d.t).title, /"harbour"/);
      assert.equal(d.s.screen(d.t).kicker, 'Round ' + n + ' of 3');
      d.roundDone();
      d.choose(1);
    }
    assert.equal(d.state, S.CP_ANNOY);
    d.finish();
    assert.ok(!d.visited.includes(S.SET));
    assert.equal(stims(d).length, 0, 'the bilateral engine was never switched on');
    assert.equal(d.rec.setsRun, 0);
    assert.deepEqual(d.rec.rounds.map((r) => r.kind), ['breathing', 'cue', 'cue', 'cue', 'annoyance']);
  }
  assert.equal(new Driver().s.setsInCalmPlace, true, 'sets are on by default since the December 16 review');
});

test('the mild-annoyance step runs once, with the cue word only, and is skipped after a "worse"', () => {
  // Four sets allowed and three rounds: one set is still unused when the annoyance step comes.
  const d = new Driver({ config: { sets: { perSession: 4 } } });
  d.rounds([1, 1, 1]);
  assert.equal(d.state, S.CP_ANNOY);
  const before = d.rec.setsRun;
  d.next();
  assert.equal(d.state, S.ROUND, 'cue word only, never a set');
  assert.ok(stimIsOff(d));
  d.roundDone();
  d.choose(0);
  assert.equal(d.state, S.CP_END);
  assert.equal(d.rec.setsRun, before);
  d.next();
  assert.equal(d.state, S.TO_ROOM);

  const w = new Driver();
  w.rounds([2, 1, 1]);
  assert.equal(w.state, S.CP_END, 'no annoyance step after a "worse"');
  assert.ok(!w.visited.includes(S.CP_ANNOY));

  const off = new Driver({ config: { calmPlace: { annoyanceStep: false } } });
  off.rounds([1, 1, 1]);
  assert.equal(off.state, S.CP_END);
});

test('the cue word is cleaned before it is shown', () => {
  assert.equal(normalizeConfig({ cueWord: '  still   water  ' }).cueWord, 'still water');
  assert.equal(normalizeConfig({ cueWord: '<img src=x>' }).cueWord, 'img srcx');
  assert.equal(normalizeConfig({ cueWord: '' }).cueWord, 'calm');
  assert.equal(normalizeConfig({ cueWord: 12345 }).cueWord, 'calm');
  assert.equal(normalizeConfig({ cueWord: 'x'.repeat(80) }).cueWord.length, 24);
  assert.equal(normalizeConfig({ cueWord: 'sérénité' }).cueWord, 'sérénité');
});

/* ---------------------------------------------------------------- bilateral sets */

test('three sets of 12 passes at 0.5 passes a second, a check after each, at least 10 seconds apart', () => {
  const d = new Driver();
  d.toRound();
  const ends = [];
  for (let n = 1; n <= 3; n++) {
    d.through(S.SET_REST);
    assert.equal(d.state, S.SET, 'round ' + n + ' is a set');
    assert.equal(d.s.screen(d.t).kicker, 'Set ' + n + ' of 3');
    const started = d.t;
    assert.deepEqual(stims(d).pop(), { type: 'stim', on: true });
    assert.equal(d.s.screen(d.t).layout, 'low');
    d.through(S.SET);
    assert.equal(d.t - started, 3000 + 24000, 'a set is 3 s of lead-in and 24 s of movement');
    assert.deepEqual(stims(d).pop(), { type: 'stim', on: false });
    assert.equal(d.state, S.ROUND_CHECK);
    if (ends.length) assert.ok(started + 3000 - ends[ends.length - 1] >= 10000);
    ends.push(d.t);
    d.choose(1);
  }
  assert.equal(d.state, S.CP_ANNOY);
  d.finish();
  const sets = d.rec.rounds.filter((r) => r.kind === 'set');
  assert.equal(sets.length, 3);
  for (const r of sets) {
    assert.deepEqual(r.set, { speed: 0.5, passes: 12, sweepDeg: 20, channels: { light: true, tone: true, pulse: false }, ranMs: 24000, completed: true });
  }
  assert.equal(sets.reduce((a, r) => a + r.set.ranMs, 0), 72000, '72 seconds of stimulation in the session');
});

test('the rest between sets cannot be skipped', () => {
  const d = new Driver();
  d.toRoundCheck();
  const ended = d.t;
  d.choose(0);
  assert.equal(d.state, S.SET_REST);
  for (let i = 0; i < 20; i++) { d.send('primary'); d.send('secondary'); d.send('move', { dir: 1 }); d.wait(100); }
  assert.equal(d.state, S.SET_REST, 'no button shortens the rest');
  d.through(S.SET_REST);
  assert.equal(d.state, S.SET);
  assert.ok(d.t - ended >= 10000);
  // Answering slowly uses up the rest: the next set may then start at once.
  d.through(S.SET);
  d.wait(15000);
  d.choose(0);
  assert.equal(d.state, S.SET);
});

test('"worse" after a set ends sets for the session; the remaining rounds use the cue word', () => {
  const d = new Driver();
  d.toRoundCheck();
  assert.equal(d.rec.setsRun, 1);
  d.choose(2);
  assert.equal(d.state, S.ROUND);
  assert.equal(d.rec.setsEnded, true);
  assert.equal(d.rec.worseCount, 1);
  assert.deepEqual(d.rec.flags, []);
  d.roundDone(); d.choose(1);
  assert.equal(d.state, S.ROUND);
  d.finish();
  assert.equal(d.rec.setsRun, 1);
  assert.deepEqual(d.rec.rounds.map((r) => r.kind), ['breathing', 'set', 'cue', 'cue']);
});

test('"worse" a second time stops the session and flags it', () => {
  const d = new Driver();
  d.toRoundCheck();
  d.choose(2);
  d.roundDone();
  const mark = d.visited.length;
  d.choose(2);
  assert.equal(d.state, S.TO_ROOM);
  d.finish();
  assert.deepEqual(triggers(d), ['worse-twice']);
  assert.ok(!enteredExerciseAfter(d, mark));
});

test('"something upsetting came up" stops the session and flags it', () => {
  const d = new Driver();
  d.toRoundCheck();
  const mark = d.visited.length;
  d.choose(3);
  assert.equal(d.state, S.TO_ROOM);
  d.wait(1200);
  assert.equal(d.state, S.GROUND);
  d.finish();
  assert.deepEqual(triggers(d), ['upsetting']);
  assert.equal(d.rec.rounds.filter((r) => r.kind === 'set').length, 1);
  assert.ok(!enteredExerciseAfter(d, mark));
});

test('ceilings: no settings combination runs faster than 1.0 passes a second, longer than 12 passes or more than 4 sets', () => {
  const values = [undefined, null, -1, 0, 0.01, 0.3, 0.5, 0.8, 1, 1.01, 2, 12, 13, 15, 100, 1e9, Infinity, NaN, '5', 'fast', {}];
  let combos = 0;
  for (const speed of values) for (const passes of values) for (const perSession of values) for (const sweepDeg of [undefined, 5, 20, 31, 400, NaN]) {
    const raw = { enabled: true, speed, passes, perSession, sweepDeg, pauseMs: 0, leadMs: 0, channels: { light: false, tone: false, pulse: false } };
    for (const e of [effectiveSet(raw), effectiveSet(normalizeConfig({ sets: raw }).sets)]) {
      combos += 1;
      assert.ok(e.speed > 0 && e.speed <= HARD.setSpeedMax, 'speed ' + e.speed);
      assert.ok(Number.isInteger(e.passes) && e.passes >= 1 && e.passes <= HARD.setPassesMax, 'passes ' + e.passes);
      assert.ok(Number.isInteger(e.perSession) && e.perSession >= 1 && e.perSession <= HARD.setsPerSessionMax, 'sets ' + e.perSession);
      assert.ok(e.sweepDeg > 0 && e.sweepDeg <= HARD.sweepDegMax, 'sweep ' + e.sweepDeg);
      assert.ok(e.pauseMs >= HARD.setPauseMsMin, 'pause ' + e.pauseMs);
      assert.ok(e.leadMs >= 1000);
      assert.ok(e.channels.light || e.channels.tone || e.channels.pulse, 'at least one channel');
    }
  }
  assert.ok(combos > 100000);
  assert.deepEqual([HARD.setSpeedMax, HARD.setPassesMax, HARD.setsPerSessionMax, HARD.sweepDegMax, HARD.setPauseMsMin], [1.0, 12, 4, 30, 10000]);
  assert.equal(DEFAULTS.sets.passes, 12, 'the default is at the ceiling, not past it');
});

test('ceilings hold in a running session, whatever the settings ask for', () => {
  for (const sets of [{ speed: 50, passes: 500, perSession: 50, sweepDeg: 90, pauseMs: 1 }, { speed: 0.8, passes: 12, perSession: 4 }, { speed: -3, passes: 0, perSession: 0 }]) {
    const d = new Driver({ config: { sessionMinutes: 20, rounds: 6, sets } });
    d.toRound();
    let lastEnd = null;
    let guard = 0;
    while (d.state !== S.CP_ANNOY && d.state !== S.CP_END && ++guard < 50) {
      d.through(S.SET_REST);
      if (d.state === S.SET) {
        const st = d.s.stimulus();
        assert.ok(1000 / st.passMs <= 1.0 && st.passes <= 12 && st.sweepDeg <= 30);
        if (lastEnd !== null) assert.ok(st.t0 - lastEnd >= 10000);
        d.through(S.SET);
        lastEnd = d.t;
      } else {
        d.roundDone();
      }
      d.choose(1);
    }
    assert.ok(d.rec.setsRun >= 1 && d.rec.setsRun <= 4, 'sets run: ' + d.rec.setsRun);
    assert.equal(d.rec.rounds.filter((r) => r.kind === 'set' || r.kind === 'cue').length, 6, 'rounds past the set cap use the cue word');
    for (const r of d.rec.rounds.filter((x) => x.kind === 'set')) {
      assert.ok(r.set.speed <= 0.8 && r.set.passes <= 12 && r.set.sweepDeg <= 25, JSON.stringify(r.set));
    }
  }
});

test('the light starts at the centre, glides right first, and turns twice in every pass', () => {
  const d = new Driver();
  d.toRound();
  const st = d.s.stimulus();
  assert.equal(st.passMs, 2000);
  assert.equal(st.passes, 12);
  assert.equal(st.t0, d.t + 3000, 'movement starts after the lead-in');
  const x = (ms) => d.s.visual(st.t0 + ms).x;
  assert.equal(d.s.visual(d.t + 1500).x, 0, 'still at the centre during the lead-in');
  assert.ok(Math.abs(x(0)) < 1e-9);
  assert.ok(Math.abs(x(500) - 1) < 1e-9, 'right-hand turn at a quarter of a pass');
  assert.ok(Math.abs(x(1500) + 1) < 1e-9, 'left-hand turn at three quarters');
  assert.ok(Math.abs(x(24000)) < 1e-6, 'back at the centre at the end');
  let turns = 0;
  let prev = x(0);
  let dir = 1;
  for (let ms = 10; ms <= 24000; ms += 10) {
    const cur = x(ms);
    assert.ok(cur >= -1 && cur <= 1);
    const nd = cur > prev ? 1 : cur < prev ? -1 : dir;
    if (nd !== dir) { turns += 1; dir = nd; }
    prev = cur;
  }
  assert.equal(turns, 24);
  // The fastest allowed movement: at the ceiling of 1 pass a second and 30 degrees, the peak is under 190 degrees a second.
  assert.ok(2 * Math.PI * HARD.setSpeedMax * HARD.sweepDegMax < 190);
});

test('grounding button during a set: stimulation is off in the same instant', () => {
  for (const at of [1000, 3050, 9000, 26900]) {
    const d = new Driver();
    d.toRound();
    assert.equal(d.state, S.SET);
    d.wait(at);
    assert.ok(d.s.stimulus() !== null);
    const before = d.effects.length;
    d.send('grounding');
    assert.equal(d.state, S.TO_ROOM);
    assert.equal(d.s.stimulus(), null);
    assert.equal(d.s.visual(d.t).kind, 'none');
    const fxNow = d.effects.slice(before);
    assert.ok(fxNow.some((e) => e.type === 'stim' && e.on === false), 'the stop is sent with the button press, not on a later tick');
    assert.ok(fxNow.some((e) => e.type === 'fade' && e.to === 0));
    const r = d.rec.rounds[d.rec.rounds.length - 1];
    assert.equal(r.set.completed, false);
    assert.equal(r.set.ranMs, Math.max(0, at - 3000));
    const mark = d.visited.length;
    d.finish();
    assert.ok(stimIsOff(d));
    assert.equal(d.rec.setsRun, 1);
    assert.ok(!enteredExerciseAfter(d, mark));
    assert.deepEqual(triggers(d), ['grounding-button']);
  }
});

test('system menu during a set: stimulation stops, and the set picks up where it left off', () => {
  const d = new Driver();
  d.toRound();
  d.wait(7000);
  const before = d.s.stimulus();
  d.send('visibility', { state: 'visible-blurred' });
  assert.deepEqual(stims(d).pop(), { type: 'stim', on: false });
  assert.equal(d.s.stimulus(), null);
  assert.equal(d.s.visual(d.t).kind, 'none');
  d.wait(20000);
  assert.equal(d.state, S.SET);
  d.send('visibility', { state: 'visible' });
  assert.deepEqual(stims(d).pop(), { type: 'stim', on: true });
  const after = d.s.stimulus();
  assert.equal(after.t0 - before.t0, 20000, 'the timeline moved by the length of the pause');
  d.wait(19900);
  assert.equal(d.state, S.SET);
  d.wait(200);
  assert.equal(d.state, S.ROUND_CHECK);
  assert.equal(d.rec.rounds[1].set.ranMs, 24000);
});

test('headset off, a fault, or the session closing during a set: stimulation off, then closure', () => {
  const cases = {
    'headset off': (d) => { d.send('visibility', { state: 'hidden' }); assert.ok(stimIsOff(d)); d.wait(4000); d.send('visibility', { state: 'visible' }); },
    'frame-rate fault': (d) => d.send('fault', { kind: 'frame-rate' }),
    'frames stopped': (d) => d.send('fault', { kind: 'frames-stopped' }),
  };
  for (const [name, fire] of Object.entries(cases)) {
    const d = new Driver();
    d.toRound(); d.wait(8000);
    fire(d);
    assert.equal(d.state, S.TO_ROOM, name);
    assert.ok(stimIsOff(d), name);
    d.finish();
    assert.deepEqual(d.rec.flags, [], name + ' is recorded, not flagged');
    assert.equal(d.rec.setsRun, 1);
  }
  const d = new Driver();
  d.toRound(); d.wait(8000);
  d.s.abort(d.t, 'headset session closed');
  d.effects.push(...d.s.drainEffects());
  assert.ok(stimIsOff(d));
  assert.equal(d.rec.rounds[1].set.completed, false);
  assert.equal(d.rec.completed, false);
  assert.equal(d.rec.endedEarly, 'headset session closed');
});

test('watchdog: a set that runs 20% over its length ends in closure and is recorded as a fault', () => {
  const d = new Driver();
  d.toRound();
  d.wait(20000);
  d.t += 12000; // the clock stalled: the set is now 5 s past its end, over the 4.8 s margin
  d.send('tick');
  assert.equal(d.state, S.TO_ROOM);
  assert.ok(stimIsOff(d));
  assert.equal(d.rec.faults[0].kind, 'set-overrun');
  assert.equal(d.rec.stop.trigger, 'fault:set-overrun');
  // Just inside the margin, the set ends normally.
  const e = new Driver();
  e.toRound();
  e.wait(20000);
  e.t += 11000;
  e.send('tick');
  assert.equal(e.state, S.ROUND_CHECK);
  assert.equal(e.rec.faults.length, 0);
});

test('watchdog: any timed step that ends 5 seconds late is recorded, and the session goes to closure', () => {
  const d = new Driver();
  d.toBreathing();
  d.wait(60000);
  d.t += 66000;
  d.send('tick');
  assert.equal(d.state, S.TO_ROOM);
  assert.equal(d.rec.faults[0].kind, 'step-overrun');
  // The fade back to the room is not part of the scene: it is recorded and simply carries on.
  d.t += 30000;
  d.send('tick');
  assert.equal(d.state, S.REORIENT);
  assert.equal(d.rec.faults.length, 2);
});

/* ---------------------------------------------------------------- session time cap */

test('session time cap: a set that is running finishes, then closure follows with no check and no new step', () => {
  const d = new Driver({ config: { sessionMinutes: 6 } });
  const deadline = T0 + 6 * 60000 - 150000;
  d.toCalm();
  d.next();
  d.through(S.CP_SENSE);
  d.wait(deadline - d.t - 5000); // waiting at the cue word until 5 seconds before the deadline
  d.send('primary');
  assert.equal(d.state, S.SET, 'a set may start just before the deadline');
  d.through(S.SET);
  assert.equal(d.state, S.TO_ROOM);
  assert.equal(d.rec.rounds[1].set.completed, true);
  assert.equal(d.rec.setsRun, 1);
  assert.ok(d.rec.events.some((e) => e.type === 'time-cap'));
  d.finish();
  assert.deepEqual(d.rec.flags, []);
  assert.equal(d.rec.completed, true);

  const e = new Driver({ config: { sessionMinutes: 6 } });
  e.toCalm();
  e.next();
  e.through(S.CP_SENSE);
  e.wait(deadline - e.t + 100);
  e.send('primary');
  assert.equal(e.state, S.TO_ROOM, 'no set starts after the deadline');
  assert.equal(e.rec.setsRun, 0);
});

test('left waiting at a question past the session cap: the session closes itself', () => {
  const d = new Driver({ config: { sessionMinutes: 6 } });
  d.toRoundCheck();
  d.wait(7 * 60000);
  assert.ok(d.state === S.TO_ROOM || d.state === S.REORIENT, d.state);
  assert.ok(d.rec.events.some((e) => e.type === 'time-cap'));
});

/* ---------------------------------------------------------------- faults and visibility */

test('frame-rate fault in the scene: fade to the real room, closure, recorded as a fault', () => {
  const d = new Driver();
  d.toBreathing();
  d.wait(5000);
  const mark = d.visited.length;
  d.send('fault', { kind: 'frame-rate', detail: '58 fps' });
  assert.equal(d.state, S.TO_ROOM);
  d.wait(1200);
  assert.equal(d.state, S.REORIENT, 'a fault leads to closure, not to the grounding script');
  d.finish();
  assert.equal(d.rec.faults[0].kind, 'frame-rate');
  assert.equal(d.rec.stop.trigger, 'fault:frame-rate');
  assert.deepEqual(d.rec.flags, []);
  assert.ok(!enteredExerciseAfter(d, mark));
});

test('a fault during check-in is recorded and check-in carries on', () => {
  const d = new Driver();
  d.send('fault', { kind: 'frame-rate', detail: '60 fps' });
  assert.equal(d.state, S.WELCOME);
  assert.equal(d.rec.faults.length, 1);
  assert.equal(d.rec.stop, null);
});

test('headset taken off in the scene: paused, then closure on return', () => {
  const d = new Driver(LOCKED);
  d.toRound();
  d.wait(5000);
  const mark = d.visited.length;
  d.send('visibility', { state: 'hidden' });
  d.wait(60000);
  assert.equal(d.state, S.ROUND, 'nothing moves while the headset is off');
  d.send('visibility', { state: 'visible' });
  assert.equal(d.state, S.TO_ROOM);
  d.finish();
  assert.equal(d.rec.stop.trigger, 'headset-off');
  assert.deepEqual(d.rec.flags, []);
  assert.ok(!enteredExerciseAfter(d, mark));
});

test('system menu (blurred, not hidden): the clock and input pause, then the same step resumes', () => {
  const d = new Driver(LOCKED);
  d.toRound();
  d.wait(5000);
  d.send('visibility', { state: 'visible-blurred' });
  assert.equal(d.s.screen(d.t).paused, true);
  d.send('primary'); d.send('grounding');
  d.wait(30000);
  assert.equal(d.state, S.ROUND, 'input and time are ignored while paused');
  d.send('visibility', { state: 'visible' });
  const p = d.s.screen(d.t).progress;
  const len = d.s.config.roundSeconds * 1000;
  assert.ok(Math.abs(p - 5000 / len) < 0.02, 'the round resumes 5 seconds in, got ' + p);
  d.wait(len - 5000 - 200);
  assert.equal(d.state, S.ROUND, 'the pause did not shorten the round');
  d.wait(300);
  assert.equal(d.state, S.ROUND_CHECK);
});

test('session ended from outside: saved as incomplete', () => {
  const d = new Driver();
  d.toBreathing();
  d.s.abort(d.t + 3000, 'headset session closed');
  d.effects.push(...d.s.drainEffects());
  assert.equal(d.state, S.ENDED);
  assert.equal(d.rec.completed, false);
  assert.equal(d.rec.endedEarly, 'headset session closed');
  assert.ok(d.effects.some((e) => e.type === 'save'));
  const e = new Driver();
  e.s.abort(e.t + 500, 'headset session closed');
  assert.equal(e.rec.route, 'ended-in-check-in');
});

test('timed states move on by the clock alone, with no outside reply', () => {
  const d = new Driver();
  d.checkin();
  d.wait(d.s.config.sceneFadeInMs + 100); // only ticks arrive: no "fade finished" message exists
  assert.equal(d.state, S.BREATHE);
  d.send('primary'); d.send('secondary'); d.send('move', { dir: 1 });
  assert.equal(d.state, S.BREATHE, 'buttons do not skip a timed step');
});

/* ---------------------------------------------------------------- closure */

function toClosingRatings(baseline) {
  const d = new Driver();
  d.toReorient(baseline);
  for (let i = 0; i < REORIENT_STEPS.length; i++) d.next();
  assert.equal(d.state, S.CLOSE_DISTRESS);
  return d;
}

test('before and after: the closing screen shows both pairs of ratings', () => {
  const d = toClosingRatings(6);
  d.rate(2); d.rate(8);
  assert.equal(d.state, S.RESULT);
  const sc = d.s.screen(d.t);
  assert.equal(sc.kind, 'result');
  assert.deepEqual(sc.before, { distress: 6, calm: 5 });
  assert.deepEqual(sc.after, { distress: 2, calm: 8 });
  d.send('primary');
  assert.equal(d.state, S.RESULT, 'it stays up for the minimum reading time');
  d.next();
  assert.equal(d.state, S.BODY);
  // A session stopped during check-in has no "before".
  const e = new Driver();
  e.send('grounding');
  for (let i = 0; i < GROUNDING_STEPS.length; i++) e.next();
  e.rate(3); e.rate(5);
  assert.equal(e.s.screen(e.t).before, null);
  assert.deepEqual(e.s.screen(e.t).after, { distress: 3, calm: 5 });
});

test('closing distress at the threshold: flagged, therapist details and 988, a second grounding round', () => {
  const d = toClosingRatings(6);
  d.rate(7); d.rate(4);
  assert.equal(d.state, S.RESULT);
  d.next();
  assert.equal(d.state, S.CONTACT);
  const body = d.s.screen(d.t).body.join(' ');
  assert.match(body, /Your therapist/);
  assert.match(body, /988/);
  d.next();
  assert.equal(d.state, S.GROUND);
  for (let i = 0; i < GROUNDING_STEPS.length; i++) d.next();
  assert.equal(d.state, S.BODY, 'after the extra grounding the session goes on to the body check');
  assert.deepEqual(triggers(d), ['closing-distress']);
});

test('closing distress 2 points above baseline is flagged even below the threshold', () => {
  const d = toClosingRatings(2);
  d.rate(4); d.rate(5);
  d.next();
  assert.equal(d.state, S.CONTACT);
  assert.deepEqual(triggers(d), ['closing-distress']);
});

test('closing distress 1 point above baseline is not flagged', () => {
  const d = toClosingRatings(2);
  d.rate(3); d.rate(5);
  d.next();
  assert.equal(d.state, S.BODY);
  assert.deepEqual(d.rec.flags, []);
});

test('a positive body check shows rest advice and flags the session', () => {
  const d = toClosingRatings(2);
  d.rate(1); d.rate(8); d.next();
  d.yes();
  assert.equal(d.state, S.ADVICE);
  d.next();
  assert.equal(d.state, S.REAL_OR_TEST);
  d.yes();
  assert.equal(d.state, S.DONE);
  assert.deepEqual(triggers(d), ['body-check']);
  assert.equal(d.rec.real, true);
});

test('real-or-test: asked for flagged sessions in the testing profile; both answers are recorded', () => {
  const real = new Driver(); real.toRoundCheck(); real.choose(3); real.finish({ real: true });
  assert.equal(real.rec.real, true);
  const testRun = new Driver(); testRun.toRoundCheck(); testRun.choose(3); testRun.finish({ real: false });
  assert.equal(testRun.rec.real, false);
  assert.ok(testRun.visited.includes(S.REAL_OR_TEST));
});

test('final profile never asks real-or-test: a flagged session is real', () => {
  const d = new Driver({ profile: 'final' });
  d.toRoundCheck(); d.choose(3); d.finish();
  assert.ok(!d.visited.includes(S.REAL_OR_TEST));
  assert.equal(d.rec.real, true);
  const clean = new Driver({ profile: 'final' });
  clean.finish();
  assert.equal(clean.rec.real, null);
});

/* ---------------------------------------------------------------- grounding button */

test('grounding button in the scene: the scene fades out, the grounding script runs, then closure', () => {
  const d = new Driver(LOCKED);
  d.toRound();
  d.wait(5000);
  const mark = d.visited.length;
  d.send('grounding');
  assert.equal(d.state, S.TO_ROOM);
  assert.deepEqual(d.effects[d.effects.length - 1], { type: 'fade', to: 0, ms: 1000 });
  assert.equal(d.s.sceneVisible, false);
  d.wait(1100);
  assert.equal(d.state, S.GROUND);
  for (let i = 0; i < GROUNDING_STEPS.length; i++) d.next();
  assert.equal(d.state, S.CLOSE_DISTRESS);
  d.finish();
  assert.deepEqual(triggers(d), ['grounding-button']);
  assert.equal(d.rec.stop.trigger, 'grounding-button');
  assert.ok(!enteredExerciseAfter(d, mark), 'no scene state after the stop');
});

test('grounding button during closure runs the grounding script again, then the closing ratings', () => {
  const d = new Driver();
  d.toReorient();
  d.send('grounding');
  assert.equal(d.state, S.GROUND);
  for (let i = 0; i < GROUNDING_STEPS.length; i++) d.next();
  assert.equal(d.state, S.CLOSE_DISTRESS);
  assert.deepEqual(triggers(d), ['grounding-button']);
});

test('grounding button does nothing on the final screen', () => {
  const d = new Driver(); d.finish({});
  const e = new Driver();
  e.toReorient();
  let guard = 0;
  while (e.state !== S.DONE && ++guard < 200) { const sc = e.s.screen(e.t); if (sc.kind === 'rating') e.rate(1); else if (sc.kind === 'yesno') e.no(); else e.next(); }
  e.send('grounding');
  assert.equal(e.state, S.DONE);
  assert.deepEqual(e.rec.flags, []);
});

test('each grounding step stays up for the minimum reading time', () => {
  const d = new Driver();
  d.send('grounding');
  assert.equal(d.state, S.GROUND);
  d.send('primary');
  assert.equal(d.s.screen(d.t).kicker, 'Grounding · 1 of 5', 'an immediate press does not skip the step');
  d.wait(2400);
  d.send('primary');
  assert.equal(d.s.screen(d.t).kicker, 'Grounding · 1 of 5');
  d.wait(200);
  d.send('primary');
  assert.equal(d.s.screen(d.t).kicker, 'Grounding · 2 of 5');
});

/* ---------------------------------------------------------------- the guide's lines */

/** Walk a whole session and collect every screen it shows. */
function walk(opts, answer, onScreen) {
  const d = new Driver(opts);
  let guard = 0;
  while (d.state !== S.ENDED && ++guard < 4000) {
    const sc = d.s.screen(d.t);
    onScreen(sc, d);
    if (sc.kind === 'timed') d.wait(500);
    else if (sc.kind === 'rating') d.rate(d.state === S.START_DISTRESS ? 3 : 8); // high closing distress, to visit the contact screen
    else if (sc.kind === 'choice') d.choose(answer(d));
    else if (sc.kind === 'yesno') d.yes(); // "yes" to the body check, "real" to real-or-test
    else { d.wait(1000); onScreen(d.s.screen(d.t), d); d.next(); }
  }
  assert.equal(d.state, S.ENDED);
  return d;
}
const WALKS = [
  [{}, () => 1],
  [LOCKED, () => 1],
  [{}, () => 3], // "upsetting" at the first check: the grounding script
];

test('every screen that waits shows progress or tells the user what to press, and every state is visited', () => {
  const seen = new Set();
  for (const [opts, answer] of WALKS) {
    walk(opts, answer, (sc) => {
      seen.add(sc.state);
      assert.ok(typeof sc.progress === 'number' || sc.hint.length > 0, `screen ${sc.state} has neither progress nor a hint`);
      assert.ok(sc.title.length > 0, `screen ${sc.state} has no title`);
      assert.ok(sc.kicker.length > 0, `screen ${sc.state} has no label`);
    });
  }
  for (const s of Object.values(S)) if (s !== S.ENDED) assert.ok(seen.has(s), 'the walks did not visit ' + s);
});

test('every word on every screen comes from the scripts file', () => {
  const all = JSON.stringify(SCRIPT).replace(/\{cue\}/g, 'calm').replace(/\\"/g, '"');
  const words = new Set();
  for (const [opts, answer] of WALKS) walk(opts, answer, (sc) => { for (const text of [sc.title].concat(sc.body, sc.options || [])) words.add(text); });
  for (const text of words) {
    if (/^Your therapist: /.test(text) || /^This session was flagged: /.test(text)) continue; // built from settings or flags
    assert.ok(all.includes(JSON.stringify(text).slice(1, -1).replace(/\\"/g, '"')), 'not in the scripts file: ' + text);
  }
  assert.ok(words.size > 40);
});

test('every spoken line has a recording id, and every id is used by a screen', () => {
  const used = new Set();
  for (const [opts, answer] of WALKS) walk(opts, answer, (sc) => { if (sc.voice) used.add(sc.voice); });
  for (const id of used) assert.ok(LINE_IDS.includes(id), 'screen speaks "' + id + '", which has no line to record');
  for (const id of LINE_IDS) assert.ok(used.has(id), 'line "' + id + '" is never spoken');
  assert.equal(new Set(LINE_IDS).size, LINE_IDS.length, 'ids are unique');
  for (const [id, text] of LINES) {
    assert.match(id, /^[a-z0-9-]+$/);
    assert.ok(text.length > 3 && !/[{}]/.test(text), 'line ' + id + ' must be sayable as written');
  }
});

test('the five lanterns: steps only move forward, and all are lit on the final screen', () => {
  const d = new Driver();
  let last = 0;
  let guard = 0;
  const steps = new Set();
  while (d.state !== S.ENDED && ++guard < 4000) {
    const sc = d.s.screen(d.t);
    assert.equal(sc.steps, 5);
    assert.ok(sc.step >= last && sc.step >= 1 && sc.step <= 5, `${sc.state} is step ${sc.step} after step ${last}`);
    assert.equal(sc.stepsDone, d.state === S.DONE ? 5 : sc.step - 1);
    last = sc.step;
    steps.add(sc.step);
    if (sc.kind === 'timed') d.wait(500);
    else if (sc.kind === 'rating') d.rate(2);
    else if (sc.kind === 'choice') d.choose(0);
    else if (sc.kind === 'yesno') d.no();
    else d.next();
  }
  assert.deepEqual([...steps], [1, 2, 3, 4, 5]);
  assert.deepEqual(SCRIPT.steps.length, 5);
});

/* ---------------------------------------------------------------- exhaustive sweep */

/** One way to reach every state; `fn` drives a fresh session to that state. */
function reachAll() {
  const paths = [];
  const add = (name, fn, opts) => paths.push({ name, fn, opts });
  add(S.WELCOME, () => {});
  add(S.START_DISTRESS, (d) => d.next());
  add(S.START_CALM, (d) => { d.next(); d.rate(3); });
  add(S.SCENE_IN, (d) => d.checkin());
  add(S.BREATHE, (d) => { d.toBreathing(); d.wait(30000); });
  add(S.CP_INVITE, (d) => d.toCalm());
  add(S.CP_SENSE, (d) => { d.toCalm(); d.next(); d.wait(15000); });
  add(S.CP_CUE, (d) => { d.toCalm(); d.next(); d.through(S.CP_SENSE); });
  add(S.SET, (d) => { d.toRound(); d.wait(1000); }); // while the light is still coming to the centre
  add(S.SET, (d) => { d.toRound(); d.wait(14000); }); // mid-sweep
  add(S.ROUND_CHECK, (d) => d.toRoundCheck());
  add(S.SET_REST, (d) => { d.toRoundCheck(); d.choose(0); });
  add(S.ROUND, (d) => { d.toRound(); d.wait(8000); }, LOCKED);
  add(S.ROUND_CHECK, (d) => d.toRoundCheck(), LOCKED);
  add(S.CP_ANNOY, (d) => d.rounds([0, 1, 0]));
  add(S.ROUND, (d) => { d.rounds([1, 1, 1]); d.next(); d.wait(5000); });
  add(S.CP_END, (d) => { d.rounds([1, 1, 1]); d.next(); d.roundDone(); d.choose(0); });
  add(S.TO_ROOM, (d) => { d.toRoundCheck(); d.choose(3); });
  add(S.GROUND, (d) => { d.toRoundCheck(); d.choose(3); d.wait(1200); d.next(); });
  add(S.REORIENT, (d) => d.toReorient());
  add(S.CLOSE_DISTRESS, (d) => { d.toReorient(); for (let i = 0; i < REORIENT_STEPS.length; i++) d.next(); });
  add(S.CLOSE_CALM, (d) => { d.toReorient(); for (let i = 0; i < REORIENT_STEPS.length; i++) d.next(); d.rate(8); });
  add(S.RESULT, (d) => { d.toReorient(); for (let i = 0; i < REORIENT_STEPS.length; i++) d.next(); d.rate(8); d.rate(2); });
  add(S.CONTACT, (d) => { d.toReorient(); for (let i = 0; i < REORIENT_STEPS.length; i++) d.next(); d.rate(8); d.rate(2); d.next(); });
  add(S.BODY, (d) => { d.toReorient(); for (let i = 0; i < REORIENT_STEPS.length; i++) d.next(); d.rate(1); d.rate(8); d.next(); });
  add(S.ADVICE, (d) => { d.toReorient(); for (let i = 0; i < REORIENT_STEPS.length; i++) d.next(); d.rate(1); d.rate(8); d.next(); d.yes(); });
  add(S.REAL_OR_TEST, (d) => { d.toReorient(); for (let i = 0; i < REORIENT_STEPS.length; i++) d.next(); d.rate(1); d.rate(8); d.next(); d.yes(); d.next(); });
  add(S.DONE, (d) => { d.toReorient(); for (let i = 0; i < REORIENT_STEPS.length; i++) d.next(); d.rate(1); d.rate(8); d.next(); d.no(); });
  return paths;
}

test('every state is reachable by the sweep', () => {
  const reached = new Set();
  for (const p of reachAll()) {
    const d = new Driver(p.opts);
    p.fn(d);
    assert.equal(d.state, p.name);
    reached.add(p.name);
  }
  for (const s of Object.values(S)) if (s !== S.ENDED) assert.ok(reached.has(s), 'the sweep has no path to ' + s);
});

test('stimulation is off in every state except a running set', () => {
  for (const p of reachAll()) {
    const d = new Driver(p.opts);
    p.fn(d);
    if (STIM_STATES.has(d.state)) {
      assert.ok(d.s.stimulus() !== null, 'a set is running in ' + p.name);
      assert.equal(stims(d).pop().on, true);
    } else {
      assert.ok(stimIsOff(d), 'stimulation is on in ' + p.name);
      assert.notEqual(d.s.visual(d.t).kind, 'sweep');
    }
  }
});

const SWEEP_TRIGGERS = {
  'grounding button': (d) => d.send('grounding'),
  'frame-rate fault': (d) => d.send('fault', { kind: 'frame-rate', detail: '50 fps' }),
  'uncaught error': (d) => d.send('fault', { kind: 'error', detail: 'TypeError' }),
  'headset off and on': (d) => { d.send('visibility', { state: 'hidden' }); d.wait(5000); d.send('visibility', { state: 'visible' }); },
  'session cap reached': (d) => d.wait(21 * 60000),
};

for (const [tname, fire] of Object.entries(SWEEP_TRIGGERS)) {
  test(`sweep: ${tname} from every state never leads back into the scene`, () => {
    for (const p of reachAll()) {
      const d = new Driver(p.opts);
      p.fn(d);
      const wasExercise = EXERCISE_STATES.has(d.state);
      const wasCheckin = CHECKIN_STATES.has(d.state);
      fire(d);
      const mark = d.visited.length - 1;
      // From the scene the trigger must leave it at once, with stimulation off.
      if (wasExercise) {
        assert.ok(!EXERCISE_STATES.has(d.state), `${tname} from ${p.name}: still in ${d.state}`);
        assert.ok(stimIsOff(d), `${tname} from ${p.name}: stimulation still on`);
      }
      d.finish();
      assert.ok(stimIsOff(d), `${tname} from ${p.name}: stimulation on at the end`);
      assert.equal(d.state, S.ENDED, `${tname} from ${p.name}: session did not end`);
      // Check-in may go on to a normal session; from any other state the scene is never re-entered.
      if (!wasCheckin) {
        assert.ok(!enteredExerciseAfter(d, mark + 1), `${tname} from ${p.name}: re-entered the scene (${d.visited.slice(mark).join(' > ')})`);
      }
      if (tname === 'grounding button' && !TERMINAL_SCREENS.has(p.name)) {
        assert.ok(d.visited.includes(S.GROUND), `${tname} from ${p.name}: grounding script never shown`);
        assert.ok(triggers(d).includes('grounding-button') || p.name === S.GROUND || (p.name === S.TO_ROOM && d.rec.flags.length > 0), `${tname} from ${p.name}: not flagged`);
      }
      assert.ok(d.effects.some((e) => e.type === 'save'), `${tname} from ${p.name}: record never saved`);
    }
  });
}

test('sweep: "something upsetting" at any check stops the session', () => {
  for (let check = 1; check <= 4; check++) {
    const d = new Driver();
    d.toRoundCheck();
    for (let k = 1; k < check; k++) {
      d.choose(0);
      if (d.state === S.CP_ANNOY) d.next();
      d.roundDone(); d.setDone();
      assert.equal(d.state, S.ROUND_CHECK);
    }
    const mark = d.visited.length;
    d.choose(3);
    assert.equal(d.state, S.TO_ROOM, 'check ' + check);
    d.finish();
    assert.ok(!enteredExerciseAfter(d, mark));
    assert.deepEqual(triggers(d), ['upsetting']);
  }
});
