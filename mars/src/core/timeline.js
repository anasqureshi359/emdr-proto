// Turns one script line into timed events: which clip starts when, what the bubble shows, how
// the sun moves and which star shines. Pure: the clip lengths are passed in.

import { displayText, voiceText, clipKey } from './script.js';

/** A guess for a clip that has no recorded length yet (about 135 words a minute). */
export function estimateSeconds(spoken) {
  const words = spoken.trim().split(/\s+/).length;
  return words <= 3 ? 0.35 + 0.3 * words : 0.4 + words * 0.44;
}

/**
 * parts: a line from script.js. vars: values for the placeholders. clipSeconds(key, spoken) → seconds.
 * Returns { clips:[{t, key, pan, spoken}], captions:[{t, text}], sun:[{t0, t1, kind}], stars:[{t0, t1, side}], length }
 * with every time in seconds from the start of the line.
 */
export function buildTimeline(parts, vars, clipSeconds) {
  const clips = [];
  const captions = [];
  const sun = [];
  const stars = [];
  let t = 0;
  const len = (spoken) => {
    const key = clipKey(spoken);
    const d = clipSeconds ? clipSeconds(key, spoken) : null;
    return { key, d: d > 0 ? d : estimateSeconds(spoken) };
  };
  const speak = (text, at, pan) => {
    const spoken = voiceText(text, vars);
    const { key, d } = len(spoken);
    clips.push({ t: at, key, pan: pan || 0, spoken, d });
    return d;
  };
  for (const p of parts) {
    if (typeof p === 'number') {
      if (captions.length) captions[captions.length - 1].open = false;
      t += p;
      continue;
    }
    if (typeof p === 'string') {
      // strings that follow each other without a silence read as one sentence on screen
      const shown = displayText(p, vars);
      const joined = captions.length && captions[captions.length - 1].open ? captions[captions.length - 1].text + ' ' + shown : shown;
      if (captions.length && captions[captions.length - 1].open) captions[captions.length - 1].text = joined;
      else captions.push({ t, text: shown, open: true });
      t += speak(p, t) + 0.12;
      continue;
    }
    if (captions.length) captions[captions.length - 1].open = false;
    if (p.count) {
      const t0 = t;
      let free = t0;
      p.count.forEach((w, i) => {
        const at = Math.max(t0 + i, free);
        free = at + speak(w, at) + 0.06;
      });
      captions.push({ t: t0, text: p.count.join(' ') });
      const t1 = t0 + p.count.length;
      if (p.sun) sun.push({ t0, t1, kind: p.sun });
      t = Math.max(t1, free);
      continue;
    }
    const t0 = t;
    let d = 0;
    if (p.say) {
      captions.push({ t: t0, text: displayText(p.say, vars) });
      d = speak(p.say, t0, p.pan);
    }
    const t1 = p.hold != null ? t0 + Math.max(p.hold, d) : t0 + d + (p.gap || 0);
    if (p.sun) sun.push({ t0, t1, kind: p.sun });
    if (p.star) stars.push({ t0, t1, side: p.star });
    t = t1;
  }
  for (const c of captions) delete c.open;
  return { clips, captions, sun, stars, length: t };
}

const ease = (k) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, k)));

/** Sun size from 0 (smallest) to 1 (largest) at time t, or null when the line does not move the sun. */
export function sunLevelAt(tl, t) {
  if (!tl || !tl.sun.length) return null;
  let level = null;
  for (const s of tl.sun) {
    if (t < s.t0) break;
    const k = (t - s.t0) / (s.t1 - s.t0);
    if (s.kind === 'grow') level = ease(k);
    else if (s.kind === 'shrink') level = 1 - ease(k);
    else if (s.kind === 'big') level = 1;
    else level = 0;
  }
  return level;
}

/** A star's soft swell and fade inside its slot: 0 at both ends, 1 in the middle. */
export function swell(k) {
  if (k <= 0 || k >= 1) return 0;
  const s = Math.sin(Math.PI * k);
  return s * s;
}

/** Brightness of the two stars, 0 to 1 each, while a line with star parts is spoken. */
export function lineStarsAt(tl, t) {
  const out = { L: 0, R: 0 };
  if (!tl) return out;
  for (const s of tl.stars) {
    if (t >= s.t0 && t < s.t1) out[s.side] = Math.max(out[s.side], swell((t - s.t0) / (s.t1 - s.t0)));
  }
  return out;
}

/**
 * Brightness of the two stars during a silent set. Left first, then right; one pass is one of each.
 * side: seconds a star stays lit. Returns { L, R, pass, done }.
 */
export function setStarsAt(t, passes, side) {
  const total = passes * 2 * side;
  if (t < 0 || t >= total) return { L: 0, R: 0, pass: t < 0 ? 0 : passes, done: t >= total };
  const i = Math.floor(t / side);
  const k = (t - i * side) / side;
  const b = swell(k);
  return i % 2 === 0 ? { L: b, R: 0, pass: Math.floor(i / 2) + 1, done: false } : { L: 0, R: b, pass: Math.floor(i / 2) + 1, done: false };
}
