// Draws one screen of the session as the guide's speech bubble. The same drawing is used
// in the headset and in the on-screen preview. The canvas is transparent outside the bubble.

import { GUIDE_NAME } from './core/scripts.js';

export const PANEL_W = 1200;
export const PANEL_H = 760;

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const C = {
  bg: 'rgba(16,20,28,0.96)', line: '#4b5a70', kicker: '#93a8bd', title: '#ffffff', body: '#e4e8ee',
  hintBg: 'rgba(30,39,52,1)', hint: '#ffd08a', quiet: '#9fb4c8', accent: '#6ea8ff', accentInk: '#0b1320',
  warn: '#d9a441', crisis: '#e0645c', cell: '#262d38', guide: '#ffcf8a', dim: '#3d4654',
};
// The bubble sits inside the canvas, leaving room at the top left for its tail.
const BX = 44;
const BY = 44;
const BR = 40;

function wrap(g, text, maxWidth) {
  const out = [];
  let line = '';
  for (const word of String(text).split(' ')) {
    const test = line ? line + ' ' + word : word;
    if (line && g.measureText(test).width > maxWidth) { out.push(line); line = word; } else line = test;
  }
  if (line) out.push(line);
  return out;
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** The bubble outline with a tail at the top left, pointing at the guide. */
function bubblePath(g, w, h) {
  const x0 = BX;
  const y0 = BY;
  const x1 = w - 6;
  const y1 = h - 6;
  g.beginPath();
  g.moveTo(x0 + 104, y0);
  g.arcTo(x1, y0, x1, y1, BR);
  g.arcTo(x1, y1, x0, y1, BR);
  g.arcTo(x0, y1, x0, y0, BR);
  g.lineTo(x0, y0 + 84);
  g.lineTo(6, 6); // the tip of the tail
  g.lineTo(x0 + 104, y0);
  g.closePath();
}

/** Five lanterns: lit for finished steps, glowing for the current one, dim for the rest. */
function lanterns(g, sc, right, y) {
  const n = sc.steps || 0;
  const gap = 46;
  for (let i = 0; i < n; i++) {
    const x = right - (n - 1 - i) * gap;
    const done = i < (sc.stepsDone || 0);
    const current = !done && i === (sc.step || 0) - 1;
    if (done || current) {
      const glow = g.createRadialGradient(x, y, 2, x, y, 22);
      glow.addColorStop(0, done ? 'rgba(255,207,138,0.55)' : 'rgba(255,207,138,0.3)');
      glow.addColorStop(1, 'rgba(255,207,138,0)');
      g.fillStyle = glow;
      g.beginPath(); g.arc(x, y, 22, 0, Math.PI * 2); g.fill();
    }
    g.beginPath(); g.arc(x, y, 11, 0, Math.PI * 2);
    if (done) { g.fillStyle = C.guide; g.fill(); } else {
      g.fillStyle = current ? 'rgba(255,207,138,0.35)' : 'rgba(0,0,0,0)';
      g.fill();
      g.strokeStyle = current ? C.guide : C.dim;
      g.lineWidth = 3;
      g.stroke();
    }
  }
}

export function drawScreen(g, sc, extra = {}) {
  const W = PANEL_W;
  const H = PANEL_H;
  const left = BX + 50;
  const right = W - 58;
  const width = right - left;
  const edge = sc.tone === 'crisis' ? C.crisis : sc.tone === 'warn' ? C.warn : C.line;
  g.clearRect(0, 0, W, H);
  bubblePath(g, W, H);
  g.fillStyle = C.bg;
  g.fill();
  g.strokeStyle = edge;
  g.lineWidth = sc.tone === 'normal' ? 5 : 10;
  g.lineJoin = 'round';
  g.stroke();

  // header: who is speaking, where we are, and the lanterns
  g.textBaseline = 'alphabetic';
  g.textAlign = 'left';
  g.font = `700 30px ${FONT}`;
  g.fillStyle = C.guide;
  g.fillText(GUIDE_NAME, left + 62, BY + 62);
  const nameW = g.measureText(GUIDE_NAME).width;
  g.font = `600 28px ${FONT}`;
  g.fillStyle = sc.tone === 'crisis' ? C.crisis : C.kicker;
  g.fillText('·  ' + (sc.kicker || ''), left + 62 + nameW + 14, BY + 62);
  lanterns(g, sc, right - 8, BY + 52);
  if (extra.corner) {
    g.textAlign = 'right';
    g.fillStyle = C.dim;
    g.font = `22px ${FONT}`;
    g.fillText(extra.corner, right, BY + 98);
    g.textAlign = 'left';
  }

  g.fillStyle = C.title;
  g.font = `600 52px ${FONT}`;
  let y = BY + 146;
  for (const line of wrap(g, sc.title || '', width)) { g.fillText(line, left, y); y += 64; }
  y += 8;
  g.fillStyle = C.body;
  g.font = `36px ${FONT}`;
  for (const para of sc.body || []) {
    for (const line of wrap(g, para, width)) { g.fillText(line, left, y); y += 48; }
    y += 8;
  }

  const footerTop = H - 102;
  if (sc.kind === 'yesno') {
    const bw = (width - 40) / 2;
    const by = footerTop - 166;
    for (const x of [left, left + bw + 40]) {
      roundRect(g, x, by, bw, 112, 16);
      g.fillStyle = C.cell; g.fill();
      g.strokeStyle = C.quiet; g.lineWidth = 3; g.stroke();
    }
    // Both answers are drawn alike on purpose: neither one is nudged.
    g.textAlign = 'center';
    g.font = `700 44px ${FONT}`;
    g.fillStyle = C.title;
    g.fillText(sc.yesLabel || 'YES', left + bw / 2, by + 56);
    g.fillText(sc.noLabel || 'NO', left + bw + 40 + bw / 2, by + 56);
    g.font = `26px ${FONT}`;
    g.fillStyle = C.hint;
    g.fillText('trigger', left + bw / 2, by + 92);
    g.fillText('grip', left + bw + 40 + bw / 2, by + 92);
    g.textAlign = 'left';
  } else if (sc.kind === 'rating') {
    const n = 11;
    const gap = 10;
    const cw = (width - gap * (n - 1)) / n;
    const cy = footerTop - 186;
    for (let i = 0; i < n; i++) {
      const x = left + i * (cw + gap);
      const on = sc.value === i;
      roundRect(g, x, cy, cw, 92, 12);
      g.fillStyle = on ? C.accent : C.cell; g.fill();
      if (!on) { g.strokeStyle = C.line; g.lineWidth = 2; g.stroke(); }
      g.fillStyle = on ? C.accentInk : C.body;
      g.font = `${on ? 700 : 500} 42px ${FONT}`;
      g.textAlign = 'center';
      g.fillText(String(i), x + cw / 2, cy + 61);
    }
    g.font = `28px ${FONT}`;
    g.fillStyle = C.quiet;
    g.textAlign = 'left'; g.fillText('0 = ' + (sc.low || ''), left, cy + 134);
    g.textAlign = 'right'; g.fillText('10 = ' + (sc.high || ''), right, cy + 134);
    g.textAlign = 'left';
  } else if (sc.kind === 'choice') {
    const rows = sc.options || [];
    const rh = 74;
    let ry = Math.max(y + 2, footerTop - rows.length * (rh + 10) - 12);
    rows.forEach((label, i) => {
      const on = sc.selected === i;
      roundRect(g, left, ry, width, rh, 14);
      g.fillStyle = on ? C.accent : C.cell; g.fill();
      if (!on) { g.strokeStyle = C.line; g.lineWidth = 2; g.stroke(); }
      g.fillStyle = on ? C.accentInk : C.body;
      g.font = `${on ? 700 : 500} 38px ${FONT}`;
      g.fillText(label, left + 26, ry + 50);
      ry += rh + 10;
    });
  } else if (sc.kind === 'result') {
    // Before and after, on the same 0 to 10 scale. Numbers only: no judgement is drawn.
    const rows = [['Distress', 'distress'], ['Calm', 'calm']];
    const barLeft = left + 190;
    const barW = width - 190 - 250;
    let ry = Math.max(y + 16, footerTop - 250);
    for (const [label, key] of rows) {
      g.font = `600 36px ${FONT}`;
      g.fillStyle = C.body;
      g.fillText(label, left, ry + 42);
      const before = sc.before ? sc.before[key] : null;
      const after = sc.after ? sc.after[key] : null;
      const bar = (value, by, colour) => {
        roundRect(g, barLeft, by, barW, 18, 9);
        g.fillStyle = C.cell; g.fill();
        if (typeof value === 'number') {
          roundRect(g, barLeft, by, Math.max(18, (value / 10) * barW), 18, 9);
          g.fillStyle = colour; g.fill();
        }
      };
      bar(before, ry + 10, C.quiet);
      bar(after, ry + 40, C.guide);
      g.font = `600 34px ${FONT}`;
      g.textAlign = 'right';
      g.fillStyle = C.quiet;
      g.fillText(typeof before === 'number' ? 'before ' + before : 'before –', right, ry + 28);
      g.fillStyle = C.guide;
      g.fillText(typeof after === 'number' ? 'after ' + after : 'after –', right, ry + 64);
      g.textAlign = 'left';
      ry += 104;
    }
  }

  if (typeof sc.progress === 'number') {
    const by = footerTop - 30;
    roundRect(g, left, by, width, 12, 6);
    g.fillStyle = C.cell; g.fill();
    roundRect(g, left, by, Math.max(0.02, Math.min(1, sc.progress)) * width, 12, 6);
    g.fillStyle = C.accent; g.fill();
  }

  // footer, clipped to the bubble's rounded bottom
  g.save();
  bubblePath(g, W, H);
  g.clip();
  g.fillStyle = C.hintBg;
  g.fillRect(BX, footerTop, W, H - footerTop);
  g.restore();
  g.font = `600 28px ${FONT}`;
  g.fillStyle = C.hint;
  g.textAlign = 'left';
  g.fillText(sc.hint || '', left, footerTop + 56);
  if (sc.showGroundingHint) {
    g.textAlign = 'right';
    g.fillStyle = C.quiet;
    g.font = `25px ${FONT}`;
    g.fillText('B or Y = stop and ground', right, footerTop + 56);
    g.textAlign = 'left';
  }

  if (sc.paused) {
    g.save();
    bubblePath(g, W, H);
    g.clip();
    g.fillStyle = 'rgba(8,10,13,0.86)';
    g.fillRect(0, 0, W, H);
    g.restore();
    g.fillStyle = C.title;
    g.textAlign = 'center';
    g.font = `600 58px ${FONT}`;
    g.fillText('Paused', W / 2, H / 2 - 6);
    g.font = `32px ${FONT}`;
    g.fillStyle = C.body;
    g.fillText('The session continues when you are back.', W / 2, H / 2 + 50);
    g.textAlign = 'left';
  }
}
