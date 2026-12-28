import test from 'node:test';
import assert from 'node:assert/strict';
import { drive, squash, SILENT } from './helpers.js';
import { LINES } from '../src/core/script.js';
import { HARD } from '../src/core/config.js';

const has = (run, id) => run.lines.includes(id);
const count = (run, id) => run.lines.filter((x) => x === id).length;
const idx = (run, id, from = 0) => run.lines.indexOf(id, from);
const STORY_LINES = Object.keys(LINES).filter((k) => /^T\d/.test(k));

// a calm run: starts at 6, comes down to 4 on the walk, sits, three sets, enough
const CALM = { C2: 6, R1: [5, 4, 4, 4], F9: 'sit', S8: 'yes', S11a: [4, 3, 3], S11b: 'more', E2: 'better', E9: 'stop', R5: 'walk' };

test('a full session follows the script from the welcome to the walk back', () => {
  const run = drive({ answers: CALM });
  assert.deepEqual(squash(run.lines), [
    'W1', 'W2', 'W4', 'W6', 'W8', 'W9', 'W10', 'G1', 'G2', 'G3', 'G4', 'G5', 'C2', 'C3', 'C8',
    'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'R1', 'R2', 'R5',
    'F1', 'F2', 'F4', 'F5', 'R1', 'R2', 'F9',
    'S1', 'S2', 'S3', 'S4', 'S5', 'S8', 'S10', 'S11a', 'S11b', 'S12', 'S11a', 'S11b', 'S13', 'S11a', 'R2',
    'E1', 'E2', 'E3', 'E6', 'E7', 'E8', 'E9', 'E10',
  ]);
  assert.equal(run.rec.ended, 'finished');
  assert.equal(run.rec.first, 6);
  assert.equal(run.rec.last, 3);
  assert.equal(run.rec.restSets, 3);
  assert.equal(run.rec.laps, 1);
  assert.equal(run.rec.storyChosen, false);
  assert.ok(run.rec.minutes > 12 && run.rec.minutes < 30, String(run.rec.minutes));
});

test('sun breathing is five breaths: two counted, two with a word, one silent', () => {
  const run = drive({ answers: CALM });
  const i = idx(run, 'B2');
  assert.deepEqual(run.lines.slice(i + 1, i + 7), ['B3', 'B3', 'B4', 'B4', 'B5', 'B6']);
});

test('box breathing is seven rounds: two counted, four with a word, one silent', () => {
  const run = drive({ answers: { ...CALM, R5: ['box', 'walk'] } });
  const i = idx(run, 'K2');
  assert.deepEqual(run.lines.slice(i + 1, i + 9), ['K3', 'K3', 'K4', 'K4', 'K4', 'K4', 'K5', 'K6']);
});

test('a start below 5 goes straight to the walk; 5 or above starts with the sun', () => {
  const low = drive({ answers: { ...CALM, C2: 4, R1: [3] }, until: (r, lines) => lines.includes('F2') });
  assert.ok(!has(low, 'B1'));
  assert.ok(has(low, 'F1'));
  const five = drive({ answers: { ...CALM, C2: 5 }, until: (r, lines) => lines.includes('B3') });
  assert.ok(has(five, 'B1'));
});

test('no answer to the first number goes straight to the breathing', () => {
  const run = drive({ answers: { ...CALM, C2: SILENT }, until: (r, lines) => lines.includes('B3') });
  assert.ok(!has(run, 'C3'));
  assert.ok(!has(run, 'X5'));
  assert.equal(run.lines[run.lines.indexOf('C2') + 1], 'B1');
});

test('handed over by a helper: the safety questions are skipped', () => {
  const run = drive({ answers: CALM, config: { start: 'handed' }, until: (r, lines) => lines.includes('G1') });
  assert.ok(!has(run, 'W4') && !has(run, 'W6'));
  assert.ok(has(run, 'W8'));
});

test('not somewhere safe: the view clears and the session ends there', () => {
  const run = drive({ answers: { W4: 'no' } });
  assert.deepEqual(run.lines, ['W1', 'W2', 'W4', 'W5']);
  assert.equal(run.rec.ended, 'not-safe');
  assert.equal(run.r.scene.visor, 'clear');
});

test('hurt, or not sure: W7, the view clears, and the voice stays until someone stops it', () => {
  for (const a of ['yes', 'unsure']) {
    const run = drive({ answers: { W4: 'yes', W6: a }, maxSeconds: 70 * 60 });
    assert.deepEqual(squash(run.lines), ['W1', 'W2', 'W4', 'W6', 'W7', 'V2']);
    assert.equal(run.r.ended, false);                 // more than an hour later it is still there
    assert.equal(run.r.scene.visor, 'clear');
    run.r.input('stop', null, run.t);
    const fx = [];
    for (let t = run.t; t < run.t + 120000 && !run.r.ended; t += 200) fx.push(...run.r.tick(t));
    assert.equal(run.r.ended, true);
    assert.equal(run.rec.ended, 'needs-help');
  }
});

test('no answer to a welcome question: follow my voice, then the walk without sections 2 and 3', () => {
  const run = drive({ answers: { W4: SILENT, V6: 'no', V7: 'yes', R1: SILENT }, until: (r, lines) => lines.includes('F4') });
  assert.deepEqual(squash(run.lines), ['W1', 'W2', 'W4', 'V1n', 'V2', 'V3', 'V5', 'V6', 'V7', 'V9', 'F1', 'F2', 'F4']);
  assert.equal(count(run, 'V2'), 2);
  assert.equal(run.rec.followed, true);
  assert.ok(!has(run, 'G1') && !has(run, 'C2'));
});

test('follow my voice: no answer about being hurt brings V8 and the voice stays', () => {
  const run = drive({ answers: { W4: SILENT, V6: SILENT }, maxSeconds: 900 });
  assert.deepEqual(squash(run.lines), ['W1', 'W2', 'W4', 'V1n', 'V2', 'V3', 'V5', 'V6', 'V8', 'V2']);
  assert.equal(run.r.ended, false);
});

test('a later question with no answer: "are you still with me?", then follow my voice', () => {
  const run = drive({ answers: { ...CALM, G2: SILENT, V6: 'no', V7: 'yes' }, until: (r, lines) => lines.includes('F1') });
  const i = idx(run, 'G2');
  assert.deepEqual(squash(run.lines.slice(i)), ['G2', 'X5', 'V1n', 'V2', 'V3', 'V5', 'V6', 'V7', 'V9', 'F1']);
});

test('an answer to "are you still with me?" counts as the answer to the question', () => {
  let t0 = null;
  const run = drive({
    answers: { ...CALM, G2: (n, r, t) => { t0 = t; return SILENT; } },
    until: (r, lines, t) => {
      if (lines[lines.length - 1] === 'X5' && r.view(t).bubble.ask.open) r.input('answer', 'work', t);
      return lines.includes('G3');
    },
  });
  assert.ok(t0 !== null);
  assert.ok(!has(run, 'V1n'));
  assert.equal(run.r.context.where, 'work');
});

test('after three rounds of breathing the voice moves on to the walk', () => {
  const run = drive({ answers: { ...CALM, R1: [6, 6, 6, 5], R5: 'sun' }, until: (r, lines) => lines.includes('F1') });
  assert.equal(count(run, 'B6'), 3);
  assert.equal(count(run, 'B1'), 1);          // on a repeat round, start at B3
  assert.equal(count(run, 'R5'), 2);
  assert.equal(run.lines[run.lines.indexOf('R6') + 1], 'F1');
});

test('the clearing opens only when the number has come down; time alone never opens it', () => {
  const run = drive({ answers: { ...CALM, C2: 6, R1: 6, F8: 'continue' }, config: { sessionMinutes: 60 }, maxSeconds: 3000 });
  assert.ok(!has(run, 'F9'));
  assert.ok(!has(run, 'S1'));
  assert.ok(count(run, 'F6') >= 6);
  assert.ok(count(run, 'F8') >= 2);
  // F8 comes after every three extra laps
  const first = idx(run, 'F8');
  assert.equal(run.lines.slice(0, first).filter((x) => x === 'F7').length, HARD.lapsBeforeAsking);
});

test('a number of 3 or below opens the clearing even with no drop', () => {
  const run = drive({ answers: { ...CALM, C2: 3, R1: 3 }, until: (r, lines) => lines.includes('F9') });
  assert.ok(has(run, 'F9'));
  assert.ok(!has(run, 'F6'));
});

test('walk a little longer: one more lap, and the clearing stays open', () => {
  const run = drive({ answers: { ...CALM, F9: ['walk', 'sit'], R1: [5, 4, 6] }, until: (r, lines) => lines.includes('S1') });
  const i = idx(run, 'F9');
  assert.deepEqual(squash(run.lines.slice(i)), ['F9', 'F6', 'F7', 'R1', 'R3', 'F9', 'S1']);
});

test('carrying it for someone else: C9 at the check-in and F3 on the walk', () => {
  const run = drive({ answers: { ...CALM, C3: 'other' }, until: (r, lines) => lines.includes('F4') });
  assert.equal(run.lines[idx(run, 'C3') + 1], 'C9');
  assert.equal(run.lines[idx(run, 'F2') + 1], 'F3');
  const plain = drive({ answers: CALM, until: (r, lines) => lines.includes('F4') });
  assert.ok(!has(plain, 'C9') && !has(plain, 'F3'));
});

test('each star set is 12 passes at 1.5 seconds a side, in silence', () => {
  const run = drive({ answers: CALM, step: 100 });
  const sets = run.rec.events.filter((e) => e.type === 'set');
  assert.equal(sets.length, 3);
  const s10 = run.rec.events.find((e) => e.type === 'line' && e.line === 'S10');
  const s11 = run.rec.events.find((e) => e.type === 'line' && e.line === 'S11a');
  const between = run.rec.events.filter((e) => e.type === 'line' && e.t > s10.t && e.t < s11.t);
  assert.deepEqual(between, []);
  assert.ok(sets[0].t - s10.t > 36, 'a set is at least 36 seconds');
});

test('not comfortable with the stars: still sky or breathing, and no sets', () => {
  const sky = drive({ answers: { ...CALM, S8: 'no', S9: 'sky' } });
  assert.ok(!has(sky, 'S10'));
  // after the still sky the voice asks the number again before saying how far they have come
  assert.deepEqual(squash(sky.lines.slice(idx(sky, 'S8'))).slice(0, 5), ['S8', 'S9', 'E1', 'R1', 'E2']);
  const br = drive({ answers: { ...CALM, S8: 'no', S9: 'breathing' }, until: (r, lines) => lines.lastIndexOf('B6') > lines.indexOf('S9') && lines.includes('S9') });
  assert.equal(br.lines[idx(br, 'S9') + 1], 'B3');
});

test('enough after the first set: straight to the walk back, without asking the number again', () => {
  const run = drive({ answers: { ...CALM, S11b: 'enough' } });
  const i = idx(run, 'S11b');
  assert.deepEqual(run.lines.slice(i + 1, i + 4), ['R2', 'E1', 'E2']);
  assert.equal(run.rec.restSets, 1);
});

test('the story section never plays in this build, even when every other condition holds', () => {
  for (const answers of [CALM, { ...CALM, S11b: 'enough' }, { ...CALM, C3: 'other' }, { ...CALM, C2: 9, R1: [8, 6, 5], S11a: [2, 1, 1] }]) {
    for (const start of ['alone', 'handed']) {
      const run = drive({ answers, config: { start, storyApproved: true } });
      for (const id of STORY_LINES) assert.ok(!has(run, id), id);
      assert.equal(run.rec.storyChosen, false);
      assert.equal(run.rec.storySets, 0);
    }
  }
});

test('(for a later build) with approval the story section follows the script and its limits', () => {
  const force = { __force: { storyApproved: true } };
  const yes = { ...CALM, T1: 'yes', T2: 'try', T5a: 3, T5b: ['continue', 'continue', 'end'], R1: [5, 4, 3] };
  const run = drive({ answers: yes, config: force, step: 100 });
  const i = idx(run, 'T1');
  assert.deepEqual(squash(run.lines.slice(i)).slice(0, 16), ['T1', 'T2', 'T3', 'T4', 'T5a', 'T5b', 'T6', 'T5a', 'T5b', 'T6', 'T5a', 'T5b', 'T7', 'T5a', 'T8', 'S13']);
  assert.equal(run.rec.storyChosen, true);
  assert.equal(run.rec.storySets, 4);
  assert.ok(has(run, 'E1'));
  // story stars are faster: half a second a side
  const sets = run.rec.events.filter((e) => e.type === 'set' && e.kind === 'story');
  const t4 = run.rec.events.find((e) => e.type === 'line' && e.line === 'T4');
  assert.ok(sets[0].t - t4.t < 30);
  // no one close by, or "another day": no story
  assert.ok(!has(drive({ answers: { ...yes, T1: 'no' }, config: force }), 'T2'));
  const later = drive({ answers: { ...yes, T2: 'later' }, config: force });
  assert.ok(has(later, 'T9') && !has(later, 'T3'));
  // a number above 6, or one that went up, or already done today: the story is not mentioned
  assert.ok(!has(drive({ answers: { ...yes, C2: 9, R1: [8], S11a: [7, 7, 7] }, config: force }), 'T2'));
  assert.ok(!has(drive({ answers: { ...yes, S11a: [3, 4, 4] }, config: force }), 'T2'));
  assert.ok(!has(drive({ answers: yes, config: force, context: { storyToday: true } }), 'T2'));
  // up to 6 middle sets, then the end
  const long = drive({ answers: { ...yes, T5b: 'continue' }, config: force, step: 100 });
  assert.equal(count(long, 'T6'), HARD.storySetsMax);
  assert.equal(count(long, 'T7'), 1);
  // the number up two sets in a row ends the story
  const up = drive({ answers: { ...yes, C2: 7, R1: [6, 6, 5], S11a: [5, 5, 5], T5a: [3, 4, 5] }, config: force, step: 100 });
  assert.equal(count(up, 'T6'), 2);
  assert.ok(has(up, 'T8') && !has(up, 'T7') && !has(up, 'D1'));
  // a rise of 2 is distress: D1, and no more story
  const hard = drive({ answers: { ...yes, T5a: [6], R1: [5, 4, 4, 3] }, config: force, step: 100, until: (r, lines) => lines.includes('D3') });
  assert.equal(hard.lines[idx(hard, 'T5a') + 1], 'D1');
});

test('distress during the stars: the stars go, the voice breathes and walks, and the clearing comes back with D4', () => {
  const run = drive({ answers: { ...CALM, S11a: [6, 3, 3, 3], R1: [5, 4, 5, 3], D4: 'stars' }, step: 100 });
  const i = idx(run, 'S11a');
  assert.deepEqual(squash(run.lines.slice(i)).slice(0, 12), ['S11a', 'D1', 'D2', 'D2r', 'R1', 'D3', 'F6', 'F7', 'R1', 'R2', 'D4', 'S10']);
  assert.equal(count(run, 'D2') + count(run, 'D2r'), 5);
  assert.equal(run.rec.distress.length, 1);
  assert.equal(run.rec.distress[0].during, 'stars');
  assert.ok(run.rec.distress[0].settledAfter > 50);
  const d1 = run.scenes.find((s) => s.stars2 === 'off' && s.ms === 3000);
  assert.ok(d1 && d1.walk === true && d1.tod === 'day');
  assert.ok(!run.lines.slice(i).includes('F9'));   // D4 takes the place of F9
});

test('distress before the stars uses "leave this for now"', () => {
  const run = drive({ answers: { ...CALM, C2: 5, R1: [7, 6, 4] }, until: (r, lines) => lines.includes('D3') });
  assert.ok(has(run, 'D1n') && !has(run, 'D1'));
});

test('after the second return to the walk the stars do not come back', () => {
  const run = drive({ answers: { ...CALM, S11a: [6, 6], R1: [5, 4, 5, 3, 5], D4: 'stars', E9: 'stop' }, step: 100 });
  assert.equal(run.rec.distress.length, 2);
  const i = run.lines.lastIndexOf('D3');
  assert.deepEqual(squash(run.lines.slice(i)), ['D3', 'F6', 'F7', 'E1', 'E5', 'E6', 'E7', 'E8', 'E9', 'E10']);
  assert.equal(count(run, 'D4'), 1);
});

test('not easing after two minutes of breathing: the room, five things, then a person', () => {
  const run = drive({ answers: { ...CALM, S11a: [7], R1: [5, 4, 8, 8], X4: 'lot' }, step: 100 });
  const i = idx(run, 'D1');
  assert.deepEqual(squash(run.lines.slice(i)), ['D1', 'D2', 'D2r', 'R1', 'D2r', 'R1', 'X3', 'X4', 'E5', 'E7', 'E10']);
  assert.equal(count(run, 'D2') + count(run, 'D2r'), 10);
  assert.equal(run.rec.ended, 'grounded');
  assert.equal(run.rec.grounded, true);
  assert.equal(run.r.scene.visor, 'clear');
  const easing = drive({ answers: { ...CALM, S11a: [7], R1: [5, 4, 8, 8, 5], X4: 'easing' }, step: 100 });
  assert.deepEqual(squash(easing.lines.slice(idx(easing, 'X4'))).slice(0, 3), ['X4', 'B3', 'E1']);
});

test('the closing line follows the numbers: E2 when lower, E4 when the same, E5 when 7 or above or higher', () => {
  const same = drive({ answers: { ...CALM, C2: 3, R1: 3, S11a: 3 } });
  assert.ok(has(same, 'E4') && !has(same, 'E2') && !has(same, 'E5'));
  const high = drive({ answers: { ...CALM, C2: 9, R1: [8, 8], S11a: [8, 7, 7] } });
  assert.ok(has(high, 'E5') && !has(high, 'E2'));
  const lower = drive({ answers: CALM });
  assert.ok(has(lower, 'E2') && has(lower, 'E3'));
  const other = drive({ answers: { ...CALM, E2: 'other' } });
  assert.ok(has(other, 'E2') && !has(other, 'E3'));
});

test('more breathing at the end starts the sun again', () => {
  const run = drive({ answers: { ...CALM, E9: ['breathing', 'stop'] }, until: (r, lines) => lines.lastIndexOf('B3') > lines.indexOf('E9') && lines.includes('E9') });
  assert.equal(run.lines[idx(run, 'E9') + 1], 'B3');
});

test('pause from anywhere: the view clears, the voice breathes, and continue picks up the same line', () => {
  const run = drive({
    answers: { ...CALM, X1: 'breathe', X11: 'continue' },
    at: { 300: (r, t) => r.input('pause', null, t) },
    until: (r, lines) => lines.includes('X11') && lines.length > lines.indexOf('X11') + 1,
  });
  const i = idx(run, 'X1');
  const cut = run.lines[i - 1];
  assert.deepEqual(run.lines.slice(i, i + 8), ['X1', 'X10', 'X10', 'X10', 'X10', 'X10', 'X11', cut]);
  const p = run.scenes.find((s) => s.quiet === true);
  assert.equal(p.visor, 'clear');
  assert.equal(p.walk, false);
  const backAgain = run.scenes[run.scenes.indexOf(p) + 1];
  assert.equal(backAgain.ms, 5000);
  assert.equal(backAgain.visor, 'on');
  assert.equal(backAgain.quiet, false);
  assert.equal(run.rec.pauses, 1);
});

test('pause: sit quietly, more breaths, and stop all work', () => {
  const quiet = drive({ answers: { ...CALM, X1: 'quiet', X11: 'stop' }, at: { 200: (r, t) => r.input('pause', null, t) } });
  assert.ok(!has(quiet, 'X10'));
  assert.deepEqual(squash(quiet.lines.slice(idx(quiet, 'X1'))), ['X1', 'X11', 'X2', 'E7', 'E8', 'E10']);
  assert.equal(quiet.rec.ended, 'stopped');
  const more = drive({ answers: { ...CALM, X1: SILENT, X11: ['more', 'continue'] }, at: { 200: (r, t) => r.input('pause', null, t) }, until: (r, lines) => lines.filter((x) => x === 'X11').length === 2 });
  assert.equal(count(more, 'X10'), 10);
});

test('stop from anywhere: the view clears at once and the goodbye lines play', () => {
  const run = drive({ answers: CALM, at: { 400: (r, t) => r.input('stop', null, t) } });
  const i = idx(run, 'X2');
  assert.deepEqual(run.lines.slice(i), ['X2', 'E7', 'E8', 'E10']);
  assert.equal(run.rec.ended, 'stopped');
  const s = run.scenes.find((x) => x.ms === 300);
  assert.equal(s.visor, 'clear');
  const fx = run.effects;
  const stopAt = fx.findIndex((e) => e.type === 'scene' && e.ms === 300);
  assert.equal(fx[stopAt - 1].type, 'voice-stop');
});

test('stop with a last number of 7 or above adds E5', () => {
  const run = drive({ answers: { ...CALM, C2: 8, R1: 8 }, at: { 300: (r, t) => r.input('stop', null, t) } });
  assert.deepEqual(run.lines.slice(idx(run, 'X2')), ['X2', 'E5', 'E7', 'E8', 'E10']);
});

test('the woods don’t feel right: back to the sun, one check-in, and the wrap-up without the walk back', () => {
  let sent = false;
  const run = drive({ answers: { ...CALM, R1: [5, 4] }, until: (r, lines, t) => { if (!sent && lines.includes('F4')) { sent = true; assert.equal(r.input('notWoods', null, t), true); } return false; } });
  const i = idx(run, 'F4');
  assert.deepEqual(squash(run.lines.slice(i)), ['F4', 'B3', 'R1', 'R2', 'E2', 'E3', 'E6', 'E7', 'E8', 'E9', 'E10']);
  assert.ok(!has(run, 'E1'));
  // it only works during the walk
  const early = drive({ answers: CALM, until: (r, lines) => lines.includes('G1') });
  assert.equal(early.r.input('notWoods', null, early.t), false);
});

test('when the session time runs out the voice heads for the walk back; the clearing does not open', () => {
  const run = drive({ answers: { ...CALM, C2: 6, R1: 6, F8: 'continue' }, config: { sessionMinutes: 10 } });
  assert.ok(!has(run, 'F9') && !has(run, 'S1'));
  assert.ok(has(run, 'E1') && has(run, 'E4') && has(run, 'E10'));
  assert.ok(run.rec.events.some((e) => e.type === 'time-cap'));
  assert.ok(run.rec.minutes < 16, String(run.rec.minutes));
  assert.equal(run.rec.ended, 'finished');
});

test('headset off: everything waits; back on, the pause question; a long absence ends the session', () => {
  const run = drive({
    answers: { ...CALM, X11: 'continue' },
    at: { 250: (r, t) => r.freeze(t), 300: (r, t) => r.unfreeze(t) },
    until: (r, lines) => lines.includes('X11') && lines.length > lines.indexOf('X11') + 1,
  });
  const before = run.rec.events.filter((e) => e.type === 'line' && e.t < 250).length;
  const during = run.rec.events.filter((e) => e.type === 'line' && e.t >= 250 && e.t < 300).length;
  assert.ok(before > 3);
  assert.equal(during, 0);
  assert.ok(has(run, 'X1') && has(run, 'X11'));
  const gone = drive({ answers: CALM, at: { 250: (r, t) => r.freeze(t), 700: (r, t) => r.unfreeze(t) } });
  assert.equal(gone.rec.ended, 'headset-off');
});

test('controller input: trigger and grip, the stick for choices and numbers, nod and shake', () => {
  const run = drive({ answers: { W4: SILENT }, until: (r, lines, t) => lines.includes('W4') && r.view(t).bubble.ask && r.view(t).bubble.ask.open });
  const { r, t } = run;
  assert.equal(r.input('nod', null, t), true);            // nod = yes
  let tt = t;
  const go = (pred) => {
    for (let i = 0; i < 4000 && !pred(); i++) {
      tt += 100; r.tick(tt);
      const v = r.view(tt);
      if (!pred() && v.bubble && v.bubble.ask && v.bubble.ask.open) r.input('primary', null, tt);   // other questions: just press
    }
  };
  go(() => r.current.line === 'W6' && r.view(tt).bubble.ask.open);
  assert.equal(r.input('shake', null, tt), true);          // shake = no (not hurt)
  go(() => r.current.line === 'G1' && r.view(tt).bubble.ask.open);
  assert.equal(r.view(tt).bubble.ask.value, 35);
  r.input('stickY', -1, tt); r.input('stickX', 1, tt); r.input('stickX', 1, tt);
  assert.equal(r.view(tt).bubble.ask.value, 47);
  r.input('primary', null, tt);
  go(() => r.current.line === 'G2' && r.view(tt).bubble.ask.open);
  r.input('stickX', 1, tt);
  assert.equal(r.view(tt).bubble.ask.sel, 1);
  r.input('stickX', -1, tt); r.input('stickX', -1, tt);
  assert.equal(r.view(tt).bubble.ask.sel, 2);
  r.input('primary', null, tt);
  assert.equal(r.context.age, 47);
  assert.equal(r.context.where, 'else');
  go(() => r.current.line === 'G5' && r.view(tt).bubble.ask.open);
  r.input('secondary', null, tt);                          // grip = no
  go(() => r.current.line === 'G6');
  assert.equal(r.current.line, 'G6');
});

test('answers are not taken while the question is still being spoken', () => {
  const run = drive({ answers: {}, fallback: 'none', until: (r, lines) => lines.includes('W4') });
  assert.equal(run.r.view(run.t).bubble.ask.open, false);
  assert.equal(run.r.input('primary', null, run.t), false);
  assert.equal(run.r.input('nod', null, run.t), false);
  assert.equal(run.r.current.line, 'W4');
});

test('the 1 to 10 number stays between 1 and 10', () => {
  const run = drive({ answers: { C2: SILENT }, until: (r, lines, t) => lines.includes('C2') && r.view(t).bubble.ask.open });
  const { r, t } = run;
  for (let i = 0; i < 20; i++) r.input('stickX', 1, t);
  assert.equal(r.view(t).bubble.ask.value, 10);
  for (let i = 0; i < 30; i++) r.input('stickX', -1, t);
  assert.equal(r.view(t).bubble.ask.value, 1);
});

test('speech (when switched on): numbers, choices, pause and stop words', () => {
  const run = drive({ answers: { C2: SILENT }, config: { speech: true, name: 'Sam' }, until: (r, lines, t) => lines.includes('C2') && r.view(t).bubble.ask.open });
  assert.ok(has(run, 'W4s') && has(run, 'W10s') && !has(run, 'W3'));
  const { r, t } = run;
  assert.equal(r.input('speech', 'um, about a seven I think', t), true);
  assert.equal(r.context.first, 7);
  let tt = t;
  for (let i = 0; i < 400 && !(r.current.line === 'C3' && r.view(tt).bubble.ask.open); i++) { tt += 100; r.tick(tt); }
  assert.equal(r.input('speech', 'something I have been carrying for someone else', tt), true);
  assert.equal(r.context.path, 'other');
  assert.equal(r.input('speech', 'can we pause', tt), true);
  assert.equal(r.view(tt).kind, 'pause');
  assert.equal(r.input('speech', 'stop', tt), true);
  assert.equal(r.view(tt).kind, 'stop');
});

test('speech: with no name saved the voice asks for one', () => {
  const run = drive({ answers: { W3: SILENT }, config: { speech: true }, until: (r, lines, t) => lines.includes('W3') && r.view(t).bubble.ask.open });
  run.r.input('speech', 'my name is sam', run.t);
  assert.equal(run.r.context.name, 'Sam');
  assert.equal(run.r.view(run.t).name, 'Sam');
});

test('speech: any mention of self-harm clears the view, shows 988 and does not resume', () => {
  const run = drive({ answers: CALM, config: { speech: true, name: 'Sam' }, at: { 300: (r, t) => r.input('speech', 'sometimes I want to kill myself', t) } });
  assert.equal(run.lines[run.lines.length - 1], 'X8');
  assert.equal(run.rec.ended, 'crisis');
  assert.equal(run.r.scene.card, '988');
  assert.equal(run.r.scene.visor, 'clear');
  assert.ok(!JSON.stringify(run.rec).includes('kill'));    // what was said is not kept
});

test('speech: "it’s happening again" brings the room back and grounds', () => {
  const run = drive({ answers: { ...CALM, X4: 'easing' }, config: { speech: true, name: 'Sam' }, at: { 400: (r, t) => r.input('speech', "it's happening again", t) }, until: (r, lines) => lines.includes('X4') });
  const i = idx(run, 'X9');
  assert.deepEqual(run.lines.slice(i, i + 3), ['X9', 'X3', 'X4']);
});

test('the head following the stars brings one gentle reminder a set', () => {
  let said = 0;
  const run = drive({ answers: CALM, step: 100, until: (r, lines, t) => { if (r.current && r.current.t === 'stars') { if (r.input('headTurn', null, t)) said += 1; } return false; } });
  assert.equal(said, 3);
  assert.equal(count(run, 'S6'), 3);
});

test('the session record has every number with its time and section, and how it ended', () => {
  const run = drive({ answers: CALM });
  const rec = run.rec;
  assert.deepEqual(rec.numbers.map((x) => x.n), [6, 5, 4, 4, 3, 3]);
  assert.deepEqual(rec.numbers.map((x) => x.section), ['first', 'sun', 'walk', 'stars', 'stars', 'stars']);
  for (let i = 1; i < rec.numbers.length; i++) assert.ok(rec.numbers[i].t > rec.numbers[i - 1].t);
  assert.equal(rec.start, 'alone');
  assert.equal(rec.sensors, false);
  assert.deepEqual(rec.about, { age: 35, where: 'home', activity: 'very', heart: 'yes' });
  assert.deepEqual(rec.followUp, { nextDay: null, oneWeek: null });
  const early = drive({ answers: { W4: 'no' } });
  assert.equal(early.rec.first, null);     // a missing number is saved as missing, never filled in
  assert.equal(early.rec.last, null);
});

test('scene changes arrive in the order the script describes', () => {
  const run = drive({ answers: CALM });
  const find = (pred) => run.scenes.findIndex(pred);
  const start = find((s) => s.place === 'edge' && s.tod === 'dawn' && s.visor === 'on');
  const path = find((s) => s.path === true);
  const walking = find((s) => s.walk === true && s.tod === 'day');
  const ahead = find((s) => s.clearing === 'ahead' && s.tod === 'dusk');
  const arrive = find((s) => s.clearing === 'arrive' && s.tod === 'night');
  const morning = find((s) => s.tod === 'morning' && s.walk === true);
  const clear = run.scenes.map((s) => s.visor === 'clear' && s.ms === 5000).lastIndexOf(true);
  assert.ok(start >= 0 && start < path && path < walking && walking < ahead && ahead < arrive && arrive < morning && morning < clear, [start, path, walking, ahead, arrive, morning, clear].join(','));
  assert.equal(run.r.scene.visor, 'clear');
  assert.ok(run.scenes.some((s) => s.card === 'words'));
  assert.ok(run.scenes.some((s) => s.card === '988'));
});

test('a signal that arrives while another is being handled is not lost', () => {
  // no name and speech on: W3 goes unanswered, so the voice is in "follow my voice" when the words come
  const run = drive({ answers: { ...CALM, W3: SILENT, V6: 'no', V7: 'yes', X4: 'easing' }, config: { speech: true }, fallback: 'none', until: (r, lines, t) => {
    if (lines.includes('V2') && !lines.includes('X9')) r.input('speech', 'it is happening again', t);
    return lines.includes('X3');
  } });
  assert.ok(has(run, 'V1') && has(run, 'X9') && has(run, 'X3'));
  assert.equal(run.r.ended, false);
});

test('(for a later build) after distress the story is not offered again that day', () => {
  const force = { __force: { storyApproved: true } };
  const run = drive({ answers: { ...CALM, S11a: [6, 3, 3, 3], R1: [5, 4, 5, 3], D4: 'stars', T1: 'yes', T2: 'try' }, config: force, step: 100 });
  assert.ok(has(run, 'D4') && has(run, 'S10') && has(run, 'E1'));
  for (const id of STORY_LINES) assert.ok(!has(run, id), id);
});
