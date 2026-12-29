// Sound: the guide's voice and a quiet forest. The voice clips come from one packed file
// (voice/lumi.pack with its index); the forest is made here with Web Audio. There are no
// chimes, taps or other sudden sounds, and every level changes slowly.

export function createAudio({ onProblem }) {
  let ctx = null;
  let master, voiceGain, ambGain;
  let pack = null;          // ArrayBuffer
  let index = null;         // { key: [offset, length, seconds] }
  const decoded = new Map();
  let live = [];
  let token = 0;
  let amb = null;
  let timer = null;
  let state = {};
  const report = (t) => { try { onProblem(t); } catch (e) { /* ignore */ } };

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC({ latencyHint: 'interactive' });
      master = ctx.createGain();
      master.connect(ctx.destination);
      voiceGain = ctx.createGain();
      voiceGain.connect(master);
      ambGain = ctx.createGain();
      ambGain.gain.value = 0;
      ambGain.connect(master);
      return true;
    } catch (e) {
      report('audio unavailable: ' + String((e && e.message) || e));
      ctx = null;
      return false;
    }
  }

  /** Call from a button press: browsers only start audio after a user action. */
  function unlock() {
    if (!ensure()) return;
    try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* ignore */ }
    if (!amb) buildAmbience();
  }

  /** Loads the voice. onProgress(0..1). Resolves to the number of clips, or 0 when there is no voice. */
  async function loadVoice(base, onProgress) {
    try {
      const meta = await (await fetch(base + 'lumi.json', { cache: 'no-cache' })).json();
      const res = await fetch(base + 'lumi.pack');
      if (!res.ok) throw new Error('voice file: ' + res.status);
      // The size the server reports can be the compressed size, so it only drives the progress
      // figure. The real check is against the index: the pack must be exactly as long as its last clip ends.
      const expected = Object.values(meta.clips).reduce((m, c) => Math.max(m, c[0] + c[1]), 0);
      if (res.body && res.body.getReader) {
        const reader = res.body.getReader();
        const chunks = [];
        let got = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
          got += value.length;
          if (onProgress) onProgress(Math.min(1, got / expected));
        }
        const buf = new Uint8Array(got);
        let at = 0;
        for (const c of chunks) { buf.set(c, at); at += c.length; }
        pack = buf.buffer;
      } else pack = await res.arrayBuffer();
      if (pack.byteLength !== expected) throw new Error(`voice file is ${pack.byteLength} bytes, expected ${expected}`);
      index = meta.clips;
      return Object.keys(index).length;
    } catch (e) {
      report('voice not loaded: ' + String((e && e.message) || e));
      pack = null;
      index = null;
      return 0;
    }
  }

  const clipSeconds = (key) => (index && index[key] ? index[key][2] : null);

  function decode(key) {
    if (decoded.has(key)) return decoded.get(key);
    const e = index && index[key];
    if (!e || !pack || !ctx) return Promise.resolve(null);
    const p = ctx.decodeAudioData(pack.slice(e[0], e[0] + e[1])).catch((err) => { report('clip ' + key + ': ' + String((err && err.message) || err)); return null; });
    decoded.set(key, p);
    if (decoded.size > 90) decoded.delete(decoded.keys().next().value);   // keep memory small
    return p;
  }

  /** clips: [{ at, key, pan }] with `at` in ms on the same clock as nowMs. */
  function playClips(clips, nowMs) {
    if (!ctx || !index) return 0;
    const mine = token;
    let n = 0;
    for (const c of clips) {
      if (!index[c.key]) continue;
      n += 1;
      const when = ctx.currentTime + Math.max(0, (c.at - nowMs) / 1000);
      decode(c.key).then((buf) => {
        if (!buf || mine !== token) return;
        const late = ctx.currentTime - when;
        if (late > 0.8) return;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const g = ctx.createGain();
        let out = g;
        if (c.pan && ctx.createStereoPanner) {
          const p = ctx.createStereoPanner();
          p.pan.value = 0.65 * Math.sign(c.pan);   // some of it stays in both ears
          g.connect(p);
          out = p;
        }
        out.connect(voiceGain);
        src.connect(g);
        src.start(Math.max(when, ctx.currentTime));
        const item = { src, g };
        live.push(item);
        src.onended = () => { live = live.filter((x) => x !== item); };
      });
    }
    return n;
  }

  /** Stops the voice with a short fade, so a cut is never a click. */
  function stopVoice() {
    token += 1;
    if (!ctx) return;
    const t = ctx.currentTime;
    for (const { src, g } of live) {
      try { g.gain.setTargetAtTime(0, t, 0.03); src.stop(t + 0.15); } catch (e) { /* already stopped */ }
    }
    live = [];
  }

  // ------------------------------------------------------------------------------------------
  // The forest
  // ------------------------------------------------------------------------------------------

  function noiseBuffer(seconds) {
    const n = Math.floor(ctx.sampleRate * seconds);
    const b = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; last = (last + 0.04 * w) / 1.04; d[i] = last * 4 + w * 0.12; }
    return b;
  }

  function loop(buf) {
    const s = ctx.createBufferSource();
    s.buffer = buf;
    s.loop = true;
    s.start();
    return s;
  }

  function buildAmbience() {
    try {
      const buf = noiseBuffer(3);
      const mk = (filters, pan) => {
        const src = loop(buf);
        let node = src;
        for (const f of filters) { const b = ctx.createBiquadFilter(); b.type = f[0]; b.frequency.value = f[1]; b.Q.value = f[2] || 0.7; node.connect(b); node = b; }
        const g = ctx.createGain();
        g.gain.value = 0;
        node.connect(g);
        if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(ambGain); } else g.connect(ambGain);
        return g;
      };
      amb = {
        wind: mk([['lowpass', 520, 0.4]]),
        creek: mk([['bandpass', 1700, 0.6], ['highpass', 800, 0.7]], 0.55),
        evening: mk([['bandpass', 4600, 9]]),
        buf,
        nextBird: 0,
        nextStep: 0,
        stepSide: 1,
        birds: 0,
        steps: 0,
      };
      // a slow swell in the wind, and a steady shimmer in the evening sound
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.07;
      const depth = ctx.createGain();
      depth.gain.value = 0.012;
      lfo.connect(depth);
      depth.connect(amb.wind.gain);
      lfo.start();
      timer = setInterval(tickAmbience, 250);
    } catch (e) {
      report('forest sound unavailable: ' + String((e && e.message) || e));
      amb = null;
    }
  }

  function chirp(t, pan) {
    const notes = 2 + Math.floor(Math.random() * 3);
    const f0 = 2300 + Math.random() * 1900;
    for (let i = 0; i < notes; i++) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const start = t + i * (0.13 + Math.random() * 0.05);
      const f = f0 * (1 + (Math.random() - 0.5) * 0.25);
      o.frequency.setValueAtTime(f, start);
      o.frequency.linearRampToValueAtTime(f * (1.1 + Math.random() * 0.25), start + 0.09);
      g.gain.setValueAtTime(0, start);
      g.gain.linearRampToValueAtTime(0.03 * amb.birds, start + 0.035);   // a soft start, never a sudden one
      g.gain.linearRampToValueAtTime(0, start + 0.12);
      o.connect(g);
      if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(ambGain); } else g.connect(ambGain);
      o.start(start);
      o.stop(start + 0.16);
    }
  }

  function footstep(t, side) {
    const s = ctx.createBufferSource();
    s.buffer = amb.buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 300;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.5 * amb.steps, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
    s.connect(lp);
    lp.connect(g);
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = 0.12 * side; g.connect(p); p.connect(ambGain); } else g.connect(ambGain);
    s.start(t, Math.random() * 2, 0.25);
  }

  function tickAmbience() {
    if (!ctx || !amb || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    if (amb.birds > 0.02 && t >= amb.nextBird) {
      chirp(t + 0.1, -0.75 + Math.random() * 0.8);   // mostly from the left
      amb.nextBird = t + 2.5 + Math.random() * 5;
    }
    if (amb.steps > 0.02) {
      const period = 1 / Math.max(0.5, state.pace || 1);
      while (amb.nextStep < t + 0.4) {
        if (amb.nextStep < t) amb.nextStep = t + 0.05;
        footstep(amb.nextStep, amb.stepSide);
        amb.stepSide = -amb.stepSide;
        amb.nextStep += period;
      }
    }
  }

  /** s: { on, tod, place, birds, steps, moving, pace, quiet, soft, visor } */
  function setAmbience(s) {
    state = s;
    if (!ctx || !amb) return;
    const t = ctx.currentTime;
    const audible = s.on && !s.quiet && s.visor === 'on' ? (s.soft ? 0.6 : 1) : 0;
    const night = s.tod === 'night' || s.tod === 'dusk';
    ambGain.gain.setTargetAtTime(audible, t, 0.9);                   // every change is slow
    amb.wind.gain.setTargetAtTime(night ? 0.045 : 0.06, t, 1.2);
    amb.creek.gain.setTargetAtTime(s.place === 'woods' && !night ? 0.05 : s.place === 'woods' ? 0.015 : 0.006, t, 2);
    amb.evening.gain.setTargetAtTime(night ? 0.05 : 0, t, 2.5);
    amb.birds = s.birds && !night ? 1 : 0;
    amb.steps = s.steps && s.moving ? 1 : 0;
  }

  function close() {
    stopVoice();
    if (timer) { clearInterval(timer); timer = null; }
  }

  return {
    unlock, loadVoice, clipSeconds, playClips, stopVoice, setAmbience, close,
    get ready() { return !!ctx && ctx.state === 'running'; },
    get voiceLoaded() { return !!index; },
    get clipCount() { return index ? Object.keys(index).length : 0; },
    async testDecode(key) { if (!ensure()) return null; const b = await decode(key); return b ? { seconds: b.duration, rate: b.sampleRate } : null; },
  };
}
