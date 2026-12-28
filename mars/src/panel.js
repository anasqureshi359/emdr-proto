// Draws the guide's speech bubble: the words being spoken, and the answers on offer. The same
// drawing is used in the headset and in the on-screen preview. Transparent outside the bubble.

import { GUIDE_NAME } from './core/script.js';

export const PANEL_W = 1200;
export const PANEL_H = 640;

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const C = {
  bg: 'rgba(17,22,31,0.93)', line: 'rgba(120,140,170,0.55)', guide: '#ffcf8a', body: '#f1f4f8', quiet: '#a9bacb',
  pill: 'rgba(52,63,80,1)', pillOn: '#ffd08a', pillInk: '#1b1408', dim: 'rgba(52,63,80,0.55)', dimInk: 'rgba(200,210,222,0.5)',
  crisis: '#ffb4a8',
};
const BX = 40;
const BY = 36;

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

function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function bubble(g, w, h) {
  const x0 = BX;
  const y0 = BY;
  const x1 = w - 6;
  const y1 = Math.min(PANEL_H - 6, h);
  const r = 36;
  g.beginPath();
  g.moveTo(x0 + 96, y0);
  g.arcTo(x1, y0, x1, y1, r);
  g.arcTo(x1, y1, x0, y1, r);
  g.arcTo(x0, y1, x0, y0, r);
  g.lineTo(x0, y0 + 76);
  g.lineTo(6, 6);
  g.lineTo(x0 + 96, y0);
  g.closePath();
  g.fillStyle = C.bg;
  g.fill();
  g.lineWidth = 2;
  g.strokeStyle = C.line;
  g.stroke();
}

/** The largest size at which the text fits: { size, lines, height }. */
function measure(g, text, maxW, maxH, sizes, weight = 400) {
  let size = sizes[sizes.length - 1];
  let lines = [];
  for (const s of sizes) {
    g.font = `${weight} ${s}px ${FONT}`;
    lines = wrap(g, text, maxW);
    size = s;
    if (lines.length * s * 1.28 <= maxH) break;
  }
  return { size, lines, height: lines.length * size * 1.28 };
}

/** Draws text as large as fits. Returns the y below the last line. */
function fitText(g, text, x, y, maxW, maxH, sizes, color, weight = 400) {
  const { size, lines } = measure(g, text, maxW, maxH, sizes, weight);
  g.font = `${weight} ${size}px ${FONT}`;
  g.fillStyle = color;
  g.textBaseline = 'top';
  let yy = y;
  for (const l of lines) { g.fillText(l, x, yy); yy += size * 1.28; }
  return yy;
}

function pills(g, items, x, y, w, sel, open, opts = {}) {
  const gap = 16;
  const n = items.length;
  const h = opts.h || 84;
  const stacked = n > 3 || items.some((it) => it.label.length > 22);
  const pw = stacked ? w : (w - gap * (n - 1)) / n;
  items.forEach((it, i) => {
    const px = stacked ? x : x + i * (pw + gap);
    const py = stacked ? y + i * (h * 0.8 + 10) : y;
    const ph = stacked ? h * 0.8 : h;
    const on = open && i === sel;
    rr(g, px, py, pw, ph, ph / 2);
    g.fillStyle = on ? C.pillOn : open ? C.pill : C.dim;
    g.fill();
    g.fillStyle = on ? C.pillInk : open ? C.body : C.dimInk;
    g.font = `600 ${stacked ? 32 : 34}px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(it.label, px + pw / 2, py + ph / 2 + 1);
    if (it.hint) {
      g.font = `400 22px ${FONT}`;
      g.fillStyle = on ? 'rgba(27,20,8,0.7)' : C.quiet;
      g.fillText(it.hint, px + pw / 2, py + ph + 22);
    }
  });
  g.textAlign = 'left';
  return stacked ? y + n * (h * 0.8 + 10) : y + h;
}

function askArea(g, ask, x, y, w, bottom) {
  const open = ask.open;
  if (ask.kind === 'yesno') {
    pills(g, [{ label: 'Yes', hint: 'trigger · nod' }, { label: 'No', hint: 'grip · shake your head' }], x, bottom - 132, w, -1, open);
    return;
  }
  if (ask.kind === 'choice') {
    const n = ask.options.length;
    const stacked = n > 3 || ask.options.some((o) => o.label.length > 22);
    const hgt = stacked ? n * 77 : 84;
    pills(g, ask.options.map((o) => ({ label: o.label })), x, bottom - hgt - 44, w, ask.sel, open);
    hint(g, 'Move the stick to choose · trigger to select', x, bottom - 30, open);
    return;
  }
  if (ask.kind === 'number') {
    const cw = (w - 9 * 10) / 10;
    const top = bottom - 150;
    for (let i = 1; i <= 10; i++) {
      const cx = x + (i - 1) * (cw + 10);
      const on = open && i === ask.value;
      rr(g, cx, top, cw, 78, 18);
      g.fillStyle = on ? C.pillOn : open ? C.pill : C.dim;
      g.fill();
      g.fillStyle = on ? C.pillInk : open ? C.body : C.dimInk;
      g.font = `700 38px ${FONT}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(String(i), cx + cw / 2, top + 40);
    }
    g.font = `400 23px ${FONT}`;
    g.fillStyle = C.quiet;
    g.textBaseline = 'top';
    g.textAlign = 'left';
    g.fillText('1 = fine', x, top + 88);
    g.textAlign = 'right';
    g.fillText('10 = really frightened', x + w, top + 88);
    g.textAlign = 'left';
    hint(g, 'Move the stick left or right · trigger to select', x, bottom - 30, open);
    return;
  }
  if (ask.kind === 'age') {
    g.font = `700 96px ${FONT}`;
    g.fillStyle = open ? C.pillOn : C.dimInk;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(ask.value), x + w / 2, bottom - 118);
    g.font = `400 44px ${FONT}`;
    g.fillStyle = C.quiet;
    g.fillText('◀', x + w / 2 - 130, bottom - 118);
    g.fillText('▶', x + w / 2 + 130, bottom - 118);
    g.textAlign = 'left';
    hint(g, 'Stick left or right: 1 year · up or down: 10 years · trigger to select', x, bottom - 30, open);
    return;
  }
  if (ask.kind === 'ack') { hint(g, 'Take your time. Press the trigger when you’re ready.', x, bottom - 30, open); return; }
  if (ask.kind === 'name') hint(g, 'Say your name.', x, bottom - 30, open);
}

function hint(g, text, x, y, open) {
  g.font = `400 24px ${FONT}`;
  g.fillStyle = open ? C.quiet : 'rgba(169,186,203,0.45)';
  g.textBaseline = 'alphabetic';
  g.textAlign = 'left';
  g.fillText(text, x, y);
}

const SIZES = [50, 44, 39, 35, 31, 28, 25];

/** v: the runner's view. Returns false when there is nothing to show. The bubble is only as tall as its content. */
export function drawPanel(g, v) {
  g.clearRect(0, 0, PANEL_W, PANEL_H);
  const b = v && v.bubble;
  const card = v && v.scene ? v.scene.card : null;
  if ((!b || !b.visible) && !card) return false;
  const x = BX + 44;
  const w = PANEL_W - 6 - 44 - x;
  const ask = b && b.visible && b.ask ? b.ask : null;
  let askH = 0;
  if (ask) {
    if (ask.kind === 'choice') askH = (ask.options.length > 3 || ask.options.some((o) => o.label.length > 22) ? ask.options.length * 77 : 84) + 70;
    else if (ask.kind === 'yesno') askH = 150;
    else if (ask.kind === 'number') askH = 170;
    else if (ask.kind === 'age') askH = 200;
    else askH = 56;
  }
  if (card === 'words') askH = 170;
  const top = BY + 66;
  let text = b && b.visible ? b.text : '';
  if (ask && ask.under && b.text !== ask.under) text = b.text + ' ' + ask.under;

  if (card === '988') {
    const tTop = BY + 214;
    const m = text ? measure(g, text, w, PANEL_H - 40 - tTop - askH, [34, 30, 27, 24]) : { height: 0 };
    const bottom = Math.min(PANEL_H - 34, tTop + m.height + askH + (askH ? 26 : 0));
    bubble(g, PANEL_W, bottom + 28);
    label(g, x);
    g.font = `700 62px ${FONT}`;
    g.fillStyle = C.crisis;
    g.textBaseline = 'top';
    g.fillText('Call or text 988', x, BY + 70);
    g.font = `400 30px ${FONT}`;
    g.fillStyle = C.body;
    g.fillText('Suicide & Crisis Lifeline, day or night. In danger: call 911.', x, BY + 148);
    if (text) fitText(g, text, x, tTop, w, PANEL_H - 40 - tTop - askH, [34, 30, 27, 24], C.quiet);
    if (ask) askArea(g, ask, x, 0, w, bottom);
    return true;
  }

  const maxH = PANEL_H - 34 - top - askH - 8;
  const m = text ? measure(g, text, w, maxH, SIZES) : { height: 0 };
  const bottom = Math.min(PANEL_H - 34, top + m.height + (askH ? askH + 22 : 6));
  bubble(g, PANEL_W, bottom + 28);
  label(g, x);
  if (text) fitText(g, text, x, top, w, maxH, SIZES, C.body);
  if (ask) askArea(g, ask, x, 0, w, bottom);
  if (card === 'words') {
    pills(g, [{ label: 'Continue', hint: 'choose it when asked' }, { label: 'Pause', hint: 'press A or X' }, { label: 'Stop', hint: 'hold B or Y' }], x, bottom - 132, w, -1, true);
  }
  return true;
}

function label(g, x) {
  g.font = `600 26px ${FONT}`;
  g.fillStyle = C.guide;
  g.textBaseline = 'top';
  g.textAlign = 'left';
  g.fillText(GUIDE_NAME, x + 62, BY + 22);
}
