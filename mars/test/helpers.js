import { createRunner } from '../src/core/runner.js';
import { normalizeConfig } from '../src/core/config.js';

export const SILENT = Symbol('silent');

/**
 * Runs a session in fast time. answers: { LINE: value | [values...] | (count, runner) => value }.
 * A line with no entry gets `fallback` (default: press the trigger). SILENT gives no answer.
 */
export function drive({ answers = {}, config = {}, raw = null, maxSeconds = 5400, step = 200, at = {}, fallback = 'primary', until = null, context } = {}) {
  const cfg = raw || { ...normalizeConfig(config), ...(config.__force || {}) };
  const r = createRunner({ config: cfg, now: 0, context, date: '2026-12-28T12:00:00' });
  const lines = [];
  const scenes = [];
  const effects = [];
  const counts = {};
  let asked = null;
  let t = 0;
  const take = (fx) => { for (const e of fx) { effects.push(e); if (e.type === 'voice') lines.push(e.line); if (e.type === 'scene') scenes.push({ t: e.at, ...e.changes, ms: e.ms }); } };
  take(r.tick(0));
  const times = Object.keys(at).map(Number).sort((a, b) => a - b);
  while (t < maxSeconds * 1000 && !r.ended) {
    t += step;
    while (times.length && times[0] * 1000 <= t) { const k = times.shift(); at[k](r, t); }
    take(r.tick(t));
    const cur = r.current;
    if (cur && cur.t === 'until') { if (t % 3000 < step) r.input('arrived', null, t); }
    const v = r.view(t);
    if (v.bubble && v.bubble.ask && v.bubble.ask.open) {
      const id = cur.under || cur.line;
      const token = cur;
      if (asked !== JSON.stringify([id, lines.length])) {
        asked = JSON.stringify([id, lines.length]);
        counts[id] = (counts[id] || 0) + 1;
        let a = answers[id];
        if (typeof a === 'function') a = a(counts[id], r, t);
        else if (Array.isArray(a)) a = a[Math.min(a.length, counts[id]) - 1];
        if (a === undefined) { if (fallback === 'primary') r.input('primary', null, t); }
        else if (a !== SILENT) r.input('answer', a, t);
        void token;
      }
    }
    take(r.tick(t));
    if (until && until(r, lines, t)) break;
  }
  return { r, lines, scenes, effects, t, rec: r.record, text: lines.join(' ') };
}

/** Removes repeated neighbours: ['B3','B3','B4'] → ['B3','B4']. */
export const squash = (lines) => lines.filter((x, i) => i === 0 || lines[i - 1] !== x);
