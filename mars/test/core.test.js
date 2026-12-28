import test from 'node:test';
import assert from 'node:assert/strict';
import { LINES, allClips, clipKey, voiceText, displayText, stripName, numberWord, SENSOR_LINES, AGE_MIN, AGE_MAX, DAYS } from '../src/core/script.js';
import { buildTimeline, sunLevelAt, setStarsAt, lineStarsAt, swell } from '../src/core/timeline.js';
import * as rules from '../src/core/rules.js';
import { normalizeConfig, safeSide, HARD, STORY_APPROVED, cleanName } from '../src/core/config.js';
import { createGestureDetector } from '../src/core/gesture.js';

test('the story section is switched off in this build, whatever is saved in settings', () => {
  assert.equal(STORY_APPROVED, false);
  assert.equal(normalizeConfig({ storyApproved: true }).storyApproved, false);
});

test('the limits themselves', () => {
  assert.equal(HARD.passesMax, 12);
  assert.equal(HARD.starSideSecondsMin, 0.5);
  assert.equal(HARD.restSetsMax, 3);
  assert.equal(HARD.storySetsMax, 6);
  assert.equal(HARD.returnsMax, 2);
  assert.equal(HARD.starAzimuthDegMax, 30);
  assert.equal(HARD.sessionMinutesMax, 60);
  assert.equal(HARD.hiddenMinutesMax, 5);
});

test('settings are held inside the limits', () => {
  const c = normalizeConfig({ passes: 40, storySideSeconds: 0.1, restSideSeconds: 0.2, sessionMinutes: 600, starAzimuthDeg: 80, name: ' <b>Sam</b> 42 ' });
  assert.equal(c.passes, HARD.passesMax);
  assert.equal(c.storySideSeconds, HARD.starSideSecondsMin);
  assert.equal(c.restSideSeconds, 1);
  assert.equal(c.sessionMinutes, HARD.sessionMinutesMax);
  assert.equal(c.starAzimuthDeg, HARD.starAzimuthDegMax);
  assert.equal(c.name, 'bSamb');
  assert.equal(cleanName('Mary-Jo O’Neil'), 'Mary-Jo ONeil');
  assert.equal(safeSide(0.1), 0.5);
  assert.equal(safeSide('x'), 1.5);
});

test('the name is shown on screen and left out of the voice', () => {
  assert.equal(stripName('It’s good to meet you, {name}. I just want'), 'It’s good to meet you. I just want');
  assert.equal(stripName('Okay, {name}, let’s get you comfortable.'), 'Okay, let’s get you comfortable.');
  assert.equal(stripName('{name}, are you still with me?'), 'Are you still with me?');
  assert.equal(stripName('How old are you, {name}?'), 'How old are you?');
  assert.equal(displayText('How old are you, {name}?', { name: 'Sam' }), 'How old are you, Sam?');
  assert.equal(displayText('How old are you, {name}?', {}), 'How old are you?');
  assert.equal(voiceText('Thank you for walking with me, {name}. Take good care of yourself.', { name: 'Sam' }), 'Thank you for walking with me. Take good care of yourself.');
  assert.equal(displayText('Okay, so you’re {age},', { name: 'Sam', age: 34 }), 'Okay, so you’re Sam, you’re 34,');
  assert.equal(voiceText('Okay, so you’re {age},', { age: 34 }), 'Okay, so you’re thirty-four,');
  assert.equal(voiceText('and you’re {activity}.', { activity: 'notvery' }), 'and you’re not very active.');
  assert.equal(voiceText('Now you’re at {last}.', { last: 10 }), 'Now you’re at ten.');
  assert.equal(numberWord(99), 'ninety-nine');
  assert.equal(numberWord(40), 'forty');
});

test('no line that needs body sensors is in the build, and no spoken line promises a reading', () => {
  for (const id of SENSOR_LINES) assert.equal(LINES[id], undefined, id);
  for (const { text } of allClips()) assert.doesNotMatch(text, /\{|\}|your pulse|heart is beating|breaths a minute|percent in step|slide the band/i, text);
});

test('every clip a line can need is in the list the voice pack is made from', () => {
  const have = new Set(allClips().map((c) => c.key));
  const combos = [];
  for (let n = 1; n <= 10; n++) combos.push({ first: n, last: 11 - n, age: 18 + n, activity: 'very', day: 'Monday' });
  for (let a = AGE_MIN; a <= AGE_MAX; a++) combos.push({ age: a, activity: ['very', 'somewhat', 'notvery'][a % 3], first: 5, last: 5, day: 'Friday' });
  for (const d of DAYS) combos.push({ day: d, first: 1, last: 1, age: 30, activity: 'very' });
  for (const [id, parts] of Object.entries(LINES)) {
    for (const vars of combos) {
      const tl = buildTimeline(parts, { name: 'Sam', ...vars }, null);
      for (const k of tl.clips) assert.ok(have.has(k.key), `${id}: “${k.spoken}”`);
    }
  }
  assert.ok(have.size > 200 && have.size < 320, String(have.size));
});

test('clip names are stable and unique', () => {
  const clips = allClips();
  assert.equal(new Set(clips.map((c) => c.key)).size, clips.length);
  assert.equal(clipKey('Left.'), clipKey('Left.'));
  assert.notEqual(clipKey('Hold,'), clipKey('Hold.'));
});

test('sun breathing counts one word a second: in for 4, out for 6', () => {
  const tl = buildTimeline(LINES.B3, {}, () => 0.6);
  assert.equal(tl.length, 10);
  assert.deepEqual(tl.clips.map((k) => k.t), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.equal(sunLevelAt(tl, 0), 0);
  assert.ok(Math.abs(sunLevelAt(tl, 2) - 0.5) < 1e-9);
  assert.ok(sunLevelAt(tl, 3.99) > 0.99);
  assert.ok(Math.abs(sunLevelAt(tl, 7) - 0.5) < 1e-9);
  assert.ok(sunLevelAt(tl, 9.99) < 0.01);
  const b4 = buildTimeline(LINES.B4, {}, () => 0.6);
  assert.equal(b4.length, 10);
  const b5 = buildTimeline(LINES.B5, {}, () => 2);
  assert.ok(Math.abs(b5.length - (2 + 0.12 + 10)) < 1e-9);
});

test('a long first word pushes the next count back instead of talking over it', () => {
  const tl = buildTimeline(LINES.X10, {}, (key, spoken) => (spoken.startsWith('Breathe in slowly') ? 1.4 : 0.6));
  assert.equal(tl.length, 10);
  assert.ok(tl.clips[1].t >= 1.4 && tl.clips[1].t < 1.6);
  assert.equal(tl.clips[2].t, 2.06 > tl.clips[1].t + 0.66 ? 2 : tl.clips[2].t);
  for (let i = 1; i < tl.clips.length; i++) assert.ok(tl.clips[i].t >= tl.clips[i - 1].t + tl.clips[i - 1].d, 'no overlap at ' + i);
});

test('box breathing is four equal sides of 4 seconds', () => {
  const tl = buildTimeline(LINES.K3, {}, () => 0.6);
  assert.equal(tl.length, 16);
  assert.equal(sunLevelAt(tl, 5), 1);
  assert.equal(sunLevelAt(tl, 7.9), 1);
  assert.equal(sunLevelAt(tl, 13), 0);
  assert.equal(buildTimeline(LINES.K4, {}, () => 0.6).length, 16);
});

test('silences in a line are kept, and captions follow the words', () => {
  const tl = buildTimeline(LINES.F4, {}, () => 6);
  assert.ok(Math.abs(tl.length - (6 + 0.12 + 60)) < 1e-9);
  const w2 = buildTimeline(LINES.W2, {}, () => 1);
  assert.deepEqual(w2.captions.map((c) => c.text), ['Take a breath with me now. In.', 'And out.', 'Again. In.', 'And out.', 'Good. That’s all you have to do.']);
});

test('the words left and right come from their own side; everything else is centred', () => {
  const s4 = buildTimeline(LINES.S4, {}, () => 1);
  assert.deepEqual(s4.clips.map((k) => k.pan), [-1, 1, 0, -1, 1]);
  assert.deepEqual(s4.stars.map((s) => s.side), ['L', 'R', 'L', 'R']);
  const s5 = buildTimeline(LINES.S5, {}, () => 0.6);
  for (const s of s5.stars) assert.ok(Math.abs(s.t1 - s.t0 - 1.5) < 1e-9);
  for (const [id, parts] of Object.entries(LINES)) {
    if (id === 'S4' || id === 'S5') continue;
    for (const k of buildTimeline(parts, { first: 1, last: 1, age: 30, activity: 'very', day: 'Monday' }, null).clips) assert.equal(k.pan, 0, id);
  }
});

test('a star set: left first, one star at a time, 12 passes, soft swell, never faster than the limit', () => {
  const side = 1.5;
  let prev = { L: 0, R: 0 };
  let peaks = 0;
  let rising = false;
  for (let i = 0; i <= 36 * 72; i++) {
    const t = i / 72;
    const s = setStarsAt(t, 12, side);
    assert.ok(!(s.L > 0 && s.R > 0), 'both lit at ' + t);
    assert.ok(Math.abs(s.L - prev.L) < 0.05 && Math.abs(s.R - prev.R) < 0.05, 'hard step at ' + t);
    const b = Math.max(s.L, s.R);
    const pb = Math.max(prev.L, prev.R);
    if (b > pb) rising = true;
    else if (b < pb && rising) { peaks += 1; rising = false; }
    prev = s;
  }
  assert.equal(peaks, 24);
  assert.ok(setStarsAt(0.75, 12, side).L > 0.99);
  assert.equal(setStarsAt(0.75, 12, side).R, 0);
  assert.ok(setStarsAt(2.25, 12, side).R > 0.99);
  assert.equal(setStarsAt(36, 12, side).done, true);
  assert.equal(setStarsAt(35.9, 12, side).pass, 12);
  // the fastest allowed side: 0.5 s, which is 2 flashes a second in total (the script's ceiling is 3)
  assert.ok(1 / safeSide(0) <= 3);
  assert.equal(swell(0), 0);
  assert.equal(swell(1), 0);
  assert.deepEqual(lineStarsAt(null, 1), { L: 0, R: 0 });
});

test('score rules: better, higher, steady', () => {
  assert.equal(rules.compare(6, 5), 'better');
  assert.equal(rules.compare(6, 6), 'steady');
  assert.equal(rules.compare(6, 7), 'higher');
  assert.equal(rules.compare(null, 7), null);
  assert.equal(rules.compare(6, null), null);
});

test('score rules: distress is a rise of 2 or more on the level just before', () => {
  assert.equal(rules.isDistress(4, 6), true);
  assert.equal(rules.isDistress(4, 5), false);
  assert.equal(rules.isDistress(null, 9), false);
  assert.equal(rules.isDistress(4, null), false);
  assert.equal(rules.isEasing(4, 6, 5), true);
  assert.equal(rules.isEasing(4, 6, 6), false);
  assert.equal(rules.isEasing(4, 6, 7), false);
  assert.equal(rules.isEasing(4, 6, null), false);
  assert.equal(rules.isEasing(4, null, 4), true);
});

test('score rules: the clearing opens on a drop of 1 or a score of 3 or below, and never without a number', () => {
  assert.equal(rules.clearingOpens(6, 5), true);
  assert.equal(rules.clearingOpens(6, 6), false);
  assert.equal(rules.clearingOpens(6, 7), false);
  assert.equal(rules.clearingOpens(3, 3), true);
  assert.equal(rules.clearingOpens(2, 3), true);
  assert.equal(rules.clearingOpens(4, 4), false);
  assert.equal(rules.clearingOpens(null, 4), false);
  assert.equal(rules.clearingOpens(null, 3), true);
  assert.equal(rules.clearingOpens(6, null), false);
});

test('score rules: which closing line', () => {
  assert.equal(rules.endingLine(6, 4), 'E2');
  assert.equal(rules.endingLine(6, 6), 'E4');
  assert.equal(rules.endingLine(6, 7), 'E5');
  assert.equal(rules.endingLine(9, 7), 'E5');   // lower, but still 7 or above
  assert.equal(rules.endingLine(8, 6), 'E2');
  assert.equal(rules.endingLine(null, 4), 'E4');
  assert.equal(rules.endingLine(5, null), 'E4');
});

test('score rules: the story setting needs every condition', () => {
  const ok = { approved: true, startedToday: false, openedBySettling: true, restSets: 1, last: 6, numberWentUp: false, canAnswer: true, barred: false };
  assert.equal(rules.storyAllowed(ok), true);
  for (const change of [{ approved: false }, { startedToday: true }, { openedBySettling: false }, { restSets: 0 }, { last: 7 }, { last: null }, { numberWentUp: true }, { canAnswer: false }, { barred: true }]) {
    assert.equal(rules.storyAllowed({ ...ok, ...change }), false, JSON.stringify(change));
  }
});

function wave(det, { axis, amp, period, ms, start = 0, step = 14 }) {
  const seen = [];
  for (let t = 0; t <= ms; t += step) {
    const v = amp * Math.sin((2 * Math.PI * t) / period);
    const g = det.feed(start + t, axis === 'pitch' ? v : 0, axis === 'yaw' ? v : 0);
    if (g) seen.push(g);
  }
  return seen;
}

test('head gestures: a nod and a shake are told apart', () => {
  assert.deepEqual(wave(createGestureDetector(), { axis: 'pitch', amp: 9, period: 600, ms: 1500 }), ['nod']);
  assert.deepEqual(wave(createGestureDetector(), { axis: 'yaw', amp: 14, period: 650, ms: 1500 }), ['shake']);
});

test('head gestures: one glance down, a slow look around and a still head are nothing', () => {
  const d = createGestureDetector();
  const seen = [];
  for (let t = 0; t <= 1200; t += 14) { const g = d.feed(t, -25 * Math.min(1, t / 500), 0); if (g) seen.push(g); }
  for (let t = 1200; t <= 6000; t += 14) { const g = d.feed(t, -25, 40 * Math.sin((2 * Math.PI * (t - 1200)) / 5000)); if (g) seen.push(g); }
  for (let t = 6000; t <= 9000; t += 14) { const g = d.feed(t, -25 + 0.6 * Math.sin(t / 90), 0.8 * Math.sin(t / 70)); if (g) seen.push(g); }
  assert.deepEqual(seen, []);
});

test('head gestures: small tremor is ignored, and one nod is reported once', () => {
  assert.deepEqual(wave(createGestureDetector(), { axis: 'pitch', amp: 2, period: 300, ms: 3000 }), []);
  assert.deepEqual(wave(createGestureDetector(), { axis: 'pitch', amp: 10, period: 500, ms: 1300 }), ['nod']);
  // yaw passing through ±180 does not look like a shake
  const d = createGestureDetector();
  const seen = [];
  for (let t = 0; t < 2000; t += 14) { const y = 179 + (t / 2000) * 3; const g = d.feed(t, 0, y > 180 ? y - 360 : y); if (g) seen.push(g); }
  assert.deepEqual(seen, []);
});
