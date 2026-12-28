// The session, written as the script reads: section by section, line by line. Each function
// yields commands (say a line, ask a question, change the scene, run a star set) and gets the
// answer back. It holds no clock and draws nothing, so it can be tested on its own.
//
// Commands:
//   { t: 'say', line }                         speak a line and wait for it to finish
//   { t: 'ask', line, kind, options, timeout } speak a line, then wait for an answer (null = none)
//   { t: 'wait', secs }
//   { t: 'stars', kind: 'rest' | 'story' }     one silent set of the two stars
//   { t: 'scene', ...changes }                 change what is shown or heard (takes no time)
//   { t: 'mark', section }, { t: 'note', ... } for the session record
//   { t: 'pause' }, { t: 'stop' }              the person chose pause or stop from a question
//
// Signals thrown into the flow from outside: FOLLOW (no answer: go to "follow my voice"),
// CAP (the session's time is up), NOT_WOODS (the woods don't feel right), FLASHBACK.

import * as rules from './rules.js';
import { HARD } from './config.js';

export const FOLLOW = { signal: 'follow' };
export const CAP = { signal: 'cap' };
export const NOT_WOODS = { signal: 'not-woods' };
export const FLASHBACK = { signal: 'flashback' };

const YES_NO = [{ id: 'yes', label: 'Yes', nod: 'yes' }, { id: 'no', label: 'No', nod: 'no' }];
const opt = (id, label, words, nod) => ({ id, label, words: words || [label.toLowerCase()], nod });

const say = (line) => ({ t: 'say', line });
const scene = (changes) => ({ t: 'scene', ...changes });
const mark = (section) => ({ t: 'mark', section });
const note = (type, data) => ({ t: 'note', type, ...(data || {}) });

/**
 * Ask a question. Returns the answer, or null when none came.
 * silence: 'nudge' (default): after 20 s ask "are you still with me?", and after 10 more go to "follow my voice"
 *          'follow': no nudge, straight to "follow my voice" (the welcome questions)
 *          'none': just carry on with null
 */
function* ask(c, line, kind, o = {}) {
  const base = { t: 'ask', line, kind, options: o.options || (kind === 'yesno' ? YES_NO : undefined), start: o.start, field: o.field };
  const silence = c.follow ? 'none' : (o.silence || 'nudge');
  let a = yield { ...base, timeout: o.timeout || (silence === 'follow' ? 10 : 20) };
  if (a !== null || silence === 'none') return a;
  if (silence === 'follow') throw FOLLOW;
  a = yield { ...base, line: 'X5', under: line, timeout: 10 };
  if (a === null) throw FOLLOW;
  return a;
}

/** Ask for the 1 to 10 number and save it. Returns the number or null. */
function* number(c, line, o = {}) {
  const n = yield* ask(c, line, 'number', { start: c.last || 5, silence: o.silence });
  if (n !== null) {
    yield note('number', { n, line });
    if (c.first === null) c.first = n;
    c.numbers += 1;
    c.prev = c.last;
    c.last = n;
    c.fresh = true;
  }
  return n;
}

/** R2, R3 or R4: how the last number compares with the starting point. */
function* feedback(c) {
  const r = rules.compare(c.first, c.last);
  if (r === 'better') yield say('R2');
  else if (r === 'steady') yield say('R3');
  else if (r === 'higher') {
    yield scene({ pace: 0.7, soft: true });   // slow the path and soften the sound
    yield say('R4');
  }
}

/** Check-in after a section. Returns 'distress' when the distress setting is met. */
function* checkIn(c) {
  const before = c.numbers;
  const n = yield* number(c, 'R1');
  if (rules.isDistress(c.base, n)) { c.trigger = n; return 'distress'; }
  if (n !== null && before > 0) yield* feedback(c);   // nothing to compare the very first number with
  return 'ok';
}

// ---------------------------------------------------------------------------------------------
// 1 to 3: welcome, getting to know you, first check-in
// ---------------------------------------------------------------------------------------------

function* helpLoop(c, line) {
  c.holdOpen = true;   // this does not end by itself: it stays until someone stops it
  yield note('help', { line });
  yield scene({ visor: 'clear', ms: 800, walk: false });
  yield say(line);
  for (;;) yield say('V2');
}

function* intro(c) {
  yield mark('welcome');
  yield scene({ place: 'edge', tod: 'dawn', visor: 'on', ms: 4000, path: false, sun: true, walk: false, birds: false });
  yield say('W1');
  yield scene({ birds: true });
  yield say('W2');
  if (!c.name && c.cfg.speech) {
    const name = yield* ask(c, 'W3', 'name', { silence: 'follow' });
    if (name) { c.name = name; yield note('name-given'); }
  }
  if (c.cfg.start === 'alone') {
    const safe = yield* ask(c, c.cfg.speech ? 'W4s' : 'W4', 'yesno', { silence: 'follow' });
    if (safe === 'no') {
      yield scene({ visor: 'clear', ms: 800 });
      yield say('W5');
      c.ended = 'not-safe';
      return 'end';
    }
    const body = yield* ask(c, 'W6', 'choice', { silence: 'follow', options: [opt('no', 'No', ['no', 'fine', 'okay'], 'no'), opt('yes', 'Yes', ['yes'], 'yes'), opt('unsure', 'Not sure', ['not sure', 'maybe', 'don’t know'])] });
    if (body !== 'no') { c.ended = 'needs-help'; yield* helpLoop(c, 'W7'); }
  }
  yield say('W8');
  yield scene({ path: true });
  yield say('W9');
  yield scene({ card: 'words' });
  yield say(c.cfg.speech ? 'W10s' : 'W10');
  yield { t: 'wait', secs: 2 };
  yield scene({ card: null });

  yield mark('know');
  c.age = yield* ask(c, 'G1', 'age', { start: 35 });
  c.where = yield* ask(c, 'G2', 'choice', { options: [opt('home', 'Home'), opt('work', 'Work'), opt('else', 'Somewhere else', ['somewhere', 'else', 'outside', 'car'])] });
  c.activity = yield* ask(c, 'G3', 'choice', { options: [opt('very', 'Very active', ['very']), opt('somewhat', 'Somewhat', ['somewhat', 'some']), opt('notvery', 'Not very', ['not very', 'not'])] });
  c.heart = yield* ask(c, 'G4', 'choice', { options: [opt('yes', 'Yes', ['yes'], 'yes'), opt('no', 'No', ['no'], 'no'), opt('unsure', 'Not sure', ['not sure', 'maybe'])] });
  for (let tries = 0; tries < 3 && c.age !== null && c.activity !== null; tries++) {
    const right = yield* ask(c, 'G5', 'yesno');
    if (right !== 'no') break;
    const part = yield* ask(c, 'G6', 'choice', { options: [opt('age', 'My age', ['age', 'old']), opt('activity', 'How active I am', ['active', 'activity'])] });
    if (part === 'age') c.age = yield* ask(c, 'G1', 'age', { start: c.age || 35 });
    else if (part === 'activity') c.activity = yield* ask(c, 'G3', 'choice', { options: [opt('very', 'Very active', ['very']), opt('somewhat', 'Somewhat', ['somewhat', 'some']), opt('notvery', 'Not very', ['not very', 'not'])] });
    else break;
  }
  yield note('about', { age: c.age, where: c.where, activity: c.activity, heart: c.heart });

  yield mark('first');
  const n = yield* number(c, 'C2', { silence: 'none' });
  if (n === null) return 'sun';   // no answer: go straight to the breathing
  const who = yield* ask(c, 'C3', 'choice', { options: [opt('me', 'Something that happened to me', ['me', 'happened']), opt('other', 'Something I carry for someone else', ['someone', 'else', 'other', 'carrying']), opt('skip', 'Skip', ['skip'])] });
  c.path = who === 'other' ? 'other' : who === 'me' ? 'me' : 'skip';
  yield note('path', { path: c.path });
  if (c.path === 'other') yield say('C9');
  yield say('C8');
  c.base = n;
  return n >= 5 ? 'sun' : 'walk';
}

// "Follow my voice": for someone who gives no answer. The voice leads, one step at a time.
function* followVoice(c) {
  c.follow = true;
  yield mark('follow');
  yield note('follow');
  yield scene({ visor: 'clear', ms: 800, walk: false, card: null });
  yield say(c.cfg.speech ? 'V1' : 'V1n');
  yield say('V2');
  yield say('V2');
  // without a breathing sensor the voice cannot tell whether they follow, so it carries on as if they do
  yield say('V3');
  yield say('V3');
  yield say('V5');
  if (c.cfg.start === 'alone') {
    const hurt = yield* ask(c, 'V6', 'yesno', { timeout: 15 });
    if (hurt !== 'no') { c.ended = 'needs-help'; yield* helpLoop(c, 'V8'); }
    const safe = yield* ask(c, 'V7', 'yesno', { timeout: 15 });
    if (safe === 'no') { yield say('W5'); c.ended = 'not-safe'; return 'end'; }
    if (safe === null) { c.ended = 'needs-help'; yield* helpLoop(c, 'V8'); }
  }
  yield say('V9');
  yield scene({ visor: 'on', ms: 4000, path: true });
  return 'walk';
}

// ---------------------------------------------------------------------------------------------
// 4 and 5: breathing
// ---------------------------------------------------------------------------------------------

function* breathing(c, kind) {
  yield mark(kind);
  c.ending = false;
  if (c.place !== 'edge') { yield scene({ place: 'edge', tod: c.walked ? 'morning' : 'dawn', walk: false, stars2: 'off', visor: 'on', ms: 2500, path: true }); c.place = 'edge'; }
  yield scene({ sun: true, walk: false, notWoods: false });
  c.base = c.last;
  if (kind === 'sun') {
    if (!c.sunDone) { yield say('B1'); yield say('B2'); }   // on a repeat round, start at B3
    c.sunDone = true;
    yield say('B3'); yield say('B3');
    yield say('B4'); yield say('B4');
    yield say('B5');
    yield say('B6');
  } else {
    if (!c.boxDone) { yield say('K1'); yield say('K2'); }
    c.boxDone = true;
    yield say('K3'); yield say('K3');
    for (let i = 0; i < 4; i++) yield say('K4');
    yield say('K5');
    yield say('K6');
  }
  c.fresh = false;
  c.breathRounds += 1;
  yield note('breathing', { kind, round: c.breathRounds });
  if ((yield* checkIn(c)) === 'distress') return 'distress';
  if (c.breathRounds >= 3) { yield say('R6'); return 'walk'; }
  const next = yield* ask(c, 'R5', 'choice', { options: [opt('sun', 'Sun breathing', ['sun']), opt('box', 'Box breathing', ['box']), opt('walk', 'A walk in the woods', ['walk', 'woods'])] });
  return next === 'sun' || next === 'box' ? next : 'walk';
}

// ---------------------------------------------------------------------------------------------
// 6: walk in the woods
// ---------------------------------------------------------------------------------------------

function* lap(c) {
  yield scene({ prop: null });
  yield say('F6');
  yield scene({ prop: 'bigtree' });
  yield say('F7');
  c.laps += 1;
  c.fresh = false;
  yield note('lap', { laps: c.laps });
  return yield* checkIn(c);
}

function* walk(c, o = {}) {
  yield mark('walk');
  c.ending = false;
  yield scene({ place: 'woods', walk: true, pace: 1, soft: false, tod: 'day', sun: false, steps: true, notWoods: true, visor: 'on', path: true });
  c.place = 'woods';
  c.base = c.last;
  let extra = 0;
  if (o.again) {
    // after distress: straight into laps, until the clearing setting is met again
    if ((yield* lap(c)) === 'distress') return 'distress';
    extra = 1;
  } else {
    yield say(c.cfg.speech ? 'F1s' : 'F1');
    yield say('F2');
    if (c.path === 'other') { yield scene({ prop: 'rock' }); yield say('F3'); }
    yield say('F4');
    yield say('F5');
    c.laps += 1;
    c.walked = true;
    c.fresh = false;
    yield note('lap', { laps: c.laps });
    if ((yield* checkIn(c)) === 'distress') return 'distress';
  }
  for (;;) {
    if (c.clearingOpen || rules.clearingOpens(c.first, c.last)) {
      if (!c.clearingOpen) yield note('clearing-opens', { n: c.last });
      c.clearingOpen = true;
      c.openedBySettling = true;
      yield scene({ clearing: 'ahead', tod: 'dusk' });
      if (c.returned) {
        const a = yield* ask(c, 'D4', 'choice', { options: [opt('sit', 'Just sit for a while', ['sit']), opt('stars', 'Follow the stars', ['stars', 'follow']), opt('finish', 'Finish for today', ['finish', 'done'])] });
        if (a === 'stars') return 'calm-stars';
        if (a === 'finish') return 'back';
        yield* arrive(c);
        yield { t: 'wait', secs: 60 };   // still sky
        return 'back';
      }
      const a = yield* ask(c, 'F9', 'choice', { options: [opt('sit', 'Sit down', ['sit']), opt('walk', 'Walk a little longer', ['walk', 'longer'])] });
      if (a !== 'walk') return 'clearing';
      yield scene({ clearing: 'pass' });
    } else if (extra > 0 && extra % HARD.lapsBeforeAsking === 0) {
      const a = yield* ask(c, 'F8', 'choice', { options: [opt('continue', 'Continue', ['continue', 'keep']), opt('pause', 'Pause', ['pause']), opt('stop', 'Stop', ['stop'])] });
      if (a === 'pause') yield { t: 'pause' };
      else if (a === 'stop') yield { t: 'stop' };
    }
    if ((yield* lap(c)) === 'distress') return 'distress';
    extra += 1;
  }
}

/** "The woods don't feel right": stay at the forest edge with the sun, B3, a check-in, then the wrap-up. */
function* edge(c) {
  yield mark('edge');
  yield note('not-woods');
  yield scene({ place: 'edge', tod: 'morning', walk: false, sun: true, steps: false, notWoods: false, visor: 'on', ms: 2500, prop: null });
  c.place = 'edge';
  yield say('B3');
  yield say('B3');
  c.fresh = false;
  if ((yield* checkIn(c)) === 'distress') return 'distress';
  return 'wrap-up';
}

// ---------------------------------------------------------------------------------------------
// 7: the clearing and the resting stars
// ---------------------------------------------------------------------------------------------

function* arrive(c) {
  yield scene({ clearing: 'arrive', tod: 'night', notWoods: false, prop: null });
  yield { t: 'until', event: 'arrived', max: 40 };   // the bench comes closer, then the walking stops
  yield scene({ walk: false, steps: false });
  c.place = 'clearing';
  c.fresh = false;   // a new part of the session: the last number no longer speaks for now
}

const REST_LINES = ['S10', 'S12', 'S13'];

/** Up to three sets of resting stars. from: which set to start with (0, 1 or 2). */
function* restSets(c, from) {
  yield mark('stars');
  c.inStars = true;
  for (let i = from; i < HARD.restSetsMax; i++) {
    yield say(REST_LINES[i]);
    yield { t: 'stars', kind: 'rest' };
    c.restSets += 1;
    c.fresh = false;
    yield note('set', { kind: 'rest', sets: c.restSets });
    yield scene({ stars2: 'dim' });
    const n = yield* number(c, 'S11a');
    if (rules.isDistress(c.base, n)) { c.trigger = n; return 'distress'; }
    if (c.prev !== null && n !== null && n > c.prev) c.numberWentUp = true;
    if (i < HARD.restSetsMax - 1) {
      const more = yield* ask(c, 'S11b', 'choice', { options: [opt('more', 'More stars', ['more', 'yes'], 'yes'), opt('enough', 'Enough for now', ['enough', 'no'], 'no')] });
      if (more !== 'more') break;
    }
  }
  yield* feedback(c);
  c.inStars = false;
  const ok = rules.storyAllowed({
    approved: c.cfg.storyApproved, startedToday: c.storyStarted || c.storyToday, openedBySettling: c.openedBySettling,
    restSets: c.restSets, last: c.last, numberWentUp: c.numberWentUp, canAnswer: !c.follow, barred: c.noStory,
  });
  return ok ? 'story' : 'back';
}

function* clearing(c) {
  yield mark('clearing');
  yield* arrive(c);
  c.base = c.last;
  yield scene({ skyStars: true });
  yield say('S1');
  yield scene({ stars2: 'even' });
  yield say('S2');
  yield say('S3');
  yield say('S4');
  yield say('S5');
  yield scene({ stars2: 'dim' });
  const ok = yield* ask(c, 'S8', 'yesno');
  if (ok === 'no') {
    yield scene({ stars2: 'even' });
    const a = yield* ask(c, 'S9', 'choice', { options: [opt('sky', 'Enjoy the sky', ['sky', 'sit']), opt('breathing', 'Go back to breathing', ['breathing', 'breathe'])] });
    if (a === 'breathing') return 'sun';
    yield { t: 'wait', secs: 60 };
    return 'back';
  }
  return yield* restSets(c, 0);
}

function* calmStars(c) {
  yield* arrive(c);
  c.base = c.last;   // calming stars only: distress() has already ruled the story out for today
  yield scene({ skyStars: true, stars2: 'dim' });
  return yield* restSets(c, 0);
}

// ---------------------------------------------------------------------------------------------
// 8: story stars. Reached only when config.STORY_APPROVED is true and every condition holds.
// ---------------------------------------------------------------------------------------------

function* story(c) {
  if (c.cfg.start === 'alone') {
    const near = yield* ask(c, 'T1', 'yesno');
    if (near !== 'yes') return 'back';
  }
  const want = yield* ask(c, 'T2', 'choice', { options: [opt('try', 'I’d like to try', ['try', 'yes'], 'yes'), opt('later', 'Leave it for another day', ['another', 'later', 'no', 'leave'], 'no')] });
  if (want !== 'try') { yield say('T9'); return 'back'; }
  yield mark('story');
  c.storyStarted = true;
  c.inStars = true;
  c.base = c.last;
  yield note('story-chosen');
  yield say('T3');
  yield say(c.path === 'other' ? 'T4o' : 'T4');
  let rises = 0;
  let sets = 0;
  let closing = false;
  for (;;) {
    yield { t: 'stars', kind: 'story' };
    sets += 1;
    c.storySets = sets;
    c.fresh = false;
    yield note('set', { kind: 'story', sets });
    yield scene({ stars2: 'dim' });
    const before = c.last;
    const n = yield* number(c, 'T5a');
    if (rules.isDistress(c.base, n)) { c.trigger = n; return 'distress'; }
    rises = n !== null && before !== null && n > before ? rises + 1 : 0;
    if (closing || rises >= 2) break;
    const a = yield* ask(c, 'T5b', 'choice', { options: [opt('continue', 'Continue', ['continue', 'next']), opt('end', 'I’ve reached the end', ['end', 'over', 'finished']), opt('pause', 'Pause', ['pause']), opt('stop', 'Stop', ['stop'])] });
    if (a === 'pause') yield { t: 'pause' };
    if (a === 'stop') yield { t: 'stop' };
    if (a === 'end' || sets >= HARD.storySetsMax + 1) {
      closing = true;
      yield say(c.path === 'other' ? 'T7o' : 'T7');
    } else yield say('T6');
  }
  yield say('T8');
  yield say('S13');
  yield { t: 'stars', kind: 'rest' };
  c.restSets += 1;
  c.fresh = false;
  yield scene({ stars2: 'dim' });
  c.inStars = false;
  if ((yield* checkIn(c)) === 'distress') return 'distress';
  return 'back';
}

// ---------------------------------------------------------------------------------------------
// When distress returns, grounding in the room, and the walk back
// ---------------------------------------------------------------------------------------------

function* distress(c) {
  c.returns += 1;
  yield mark('distress');
  yield note('distress', { n: c.trigger, during: c.inStars ? 'stars' : c.place, returns: c.returns });
  const hadStars = c.inStars;
  c.inStars = false;
  c.noStory = true;
  // the stars fade out over 3 seconds and the path returns in soft daylight
  yield scene({ stars2: 'off', ms: 3000, place: 'woods', clearing: 'pass', walk: true, pace: 0.6, tod: 'day', sun: false, steps: true, skyStars: false, visor: 'on', notWoods: false, prop: null });
  c.place = 'woods';
  yield say(hadStars ? 'D1' : 'D1n');
  yield say('D2');
  for (let i = 0; i < 4; i++) yield say('D2r');
  let n = yield* number(c, 'R1');
  if (!rules.isEasing(c.base, c.trigger, n)) {
    for (let i = 0; i < 5; i++) yield say('D2r');   // about two minutes of the D lines in all
    n = yield* number(c, 'R1');
    if (!rules.isEasing(c.base, c.trigger, n)) return 'ground';
  }
  yield say('D3');
  yield note('settled', { n });
  c.base = c.last;
  if (c.returns >= HARD.returnsMax) {
    // after the second return to the walk the stars do not come back: finish the walk, then E1 and E5
    c.noStars = true;
    yield scene({ pace: 1 });
    yield say('F6');
    yield say('F7');
    c.laps += 1;
    return 'back-e5';
  }
  c.returned = true;
  c.clearingOpen = false;
  return 'walk-again';
}

function* ground(c) {
  yield mark('ground');
  yield note('grounded');
  c.grounded = true;
  yield scene({ visor: 'clear', ms: 800, walk: false, stars2: 'off', steps: false });
  yield say('X3');
  const a = yield* ask(c, 'X4', 'choice', { silence: 'none', timeout: 25, options: [opt('easing', 'It’s easing', ['easing', 'better']), opt('lot', 'Still a lot', ['lot', 'still', 'worse'])] });
  if (a === 'easing') {
    yield scene({ place: 'edge', tod: 'morning', sun: true, visor: 'on', ms: 4000 });
    c.place = 'edge';
    yield say('B3');
    return 'back';
  }
  // still a lot, or no answer: E5, then E7 and E10. Do not return to section 8.
  c.ending = true;
  yield* ackLine(c, 'E5');
  yield scene({ card: '988' });
  yield say('E7');
  yield say('E10');
  c.ended = 'grounded';
  return 'end';
}

/** A line that waits for the person: they answer aloud or to themselves, then press when ready. */
function* ackLine(c, line) {
  yield { t: 'ask', line, kind: 'ack', timeout: 25 };
}

/** The walk back and the wrap-up. o.noWalk: already at the forest edge. o.e5: always use E5. */
function* back(c, o = {}) {
  yield mark('back');
  c.ending = true;
  c.inStars = false;
  if (!o.noWalk) {
    yield scene({ place: 'woods', clearing: 'pass', walk: true, pace: 1, soft: false, tod: 'morning', stars2: 'off', skyStars: false, steps: true, sun: false, visor: 'on', notWoods: false, prop: null });
    c.place = 'woods';
    yield say('E1');
  }
  // the voice always asks for the number before saying how far they have come
  if (!c.fresh) yield* number(c, 'R1', { silence: 'none' });
  const line = o.e5 ? 'E5' : rules.endingLine(c.first, c.last);
  yield note('wrap-up', { line, first: c.first, last: c.last });
  if (line === 'E2') {
    const a = yield* ask(c, 'E2', 'choice', { silence: 'none', timeout: 30, options: [opt('better', 'I feel better', ['better', 'good', 'calmer', 'lighter']), opt('other', 'Something else', ['same', 'not', 'else', 'tired'])] });
    yield note('own-words', { a });
    if (a === 'better') yield say('E3');
  } else if (line === 'E5') yield* ackLine(c, 'E5');
  else yield say('E4');
  yield say('E6');
  yield scene({ card: '988' });
  yield say('E7');
  yield scene({ card: null });
  yield say('E8');
  const a = yield* ask(c, 'E9', 'choice', { silence: 'none', timeout: 25, options: [opt('stop', 'Stop here', ['stop', 'done', 'finish']), opt('breathing', 'More breathing', ['breathing', 'breathe', 'more'])] });
  if (a === 'breathing' && !c.capped) return 'sun';
  yield scene({ visor: 'clear', ms: 5000, walk: false });
  yield say('E10');
  c.ended = c.ended || 'finished';
  return 'end';
}

// ---------------------------------------------------------------------------------------------
// The whole session
// ---------------------------------------------------------------------------------------------

const STEPS = {
  intro,
  sun: (c) => breathing(c, 'sun'),
  box: (c) => breathing(c, 'box'),
  walk: (c) => walk(c),
  'walk-again': (c) => walk(c, { again: true }),
  edge,
  clearing,
  'calm-stars': calmStars,
  story,
  distress,
  ground,
  back: (c) => back(c),
  'back-e5': (c) => back(c, { e5: true }),
  'wrap-up': (c) => back(c, { noWalk: true }),
};

function* recover(c, e) {
  if (e === FOLLOW) return yield* followVoice(c);
  if (e === CAP) { c.capped = true; return c.ending ? 'wrap-up' : 'back'; }
  if (e === NOT_WOODS) return 'edge';
  if (e === FLASHBACK) {
    yield note('flashback');
    yield scene({ visor: 'clear', ms: 400, walk: false, stars2: 'off' });
    yield say('X9');
    return 'ground';
  }
  throw e;
}

const isSignal = (e) => e === FOLLOW || e === CAP || e === NOT_WOODS || e === FLASHBACK;

export function* main(c) {
  let next = 'intro';
  let pending = null;
  while (next !== 'end') {
    try {
      if (pending) { const e = pending; pending = null; next = yield* recover(c, e); }
      else next = yield* STEPS[next](c);
    } catch (e) {
      if (!isSignal(e)) throw e;
      pending = e;   // a signal can arrive at any point, even while another one is being handled
    }
  }
}

/** Pause (X1): voice only, with slow breathing. Returns 'continue' or 'stop'. */
export function* pauseFlow(c) {
  yield note('pause');
  yield scene({ visor: 'clear', ms: 600, walk: false, quiet: true, card: null });
  const how = yield { t: 'ask', line: 'X1', kind: 'choice', timeout: 1, early: true, options: [opt('breathe', 'Breathe together', ['breathe']), opt('quiet', 'Sit quietly', ['quiet', 'quietly'])] };
  if (how === 'quiet') yield { t: 'wait', secs: 60 };
  else for (let i = 0; i < 5; i++) yield say('X10');
  for (;;) {
    const a = yield* ask(c, 'X11', 'choice', { options: [opt('continue', 'Continue', ['continue', 'ready', 'walk']), opt('more', 'A few more breaths', ['more', 'breaths']), opt('stop', 'Stop here', ['stop'])] });
    if (a === 'continue' || a === null) return 'continue';   // no answer to a choice: carry on gently
    if (a === 'stop') return 'stop';
    for (let i = 0; i < 5; i++) yield say('X10');
  }
}

/** Stop (X2): the view clears at once, a short goodbye, and the session ends. */
export function* stopFlow(c) {
  yield mark('stop');
  c.ending = true;
  yield scene({ visor: 'clear', ms: 300, walk: false, stars2: 'off', steps: false, card: null });
  yield say('X2');
  if (c.last !== null && c.last >= 7) yield* ackLine(c, 'E5');
  yield scene({ card: '988' });
  yield say('E7');
  yield scene({ card: null });
  yield say('E8');
  yield say('E10');
  c.ended = c.ended || 'stopped';
}

/** Any mention of suicide or self-harm (X8). Only reachable when speech is on. The session does not resume. */
export function* crisisFlow(c) {
  yield mark('crisis');
  yield note('crisis');
  c.ending = true;
  yield scene({ visor: 'clear', ms: 300, walk: false, stars2: 'off', steps: false, card: '988' });
  yield { t: 'ask', line: 'X8', kind: 'yesno', timeout: 30 };
  c.ended = 'crisis';
}

export function newContext(cfg, extra = {}) {
  return {
    cfg, name: cfg.name || '', follow: false, ending: false, holdOpen: false, capped: false,
    first: null, last: null, prev: null, base: null, trigger: null, fresh: false, numbers: 0,
    age: null, where: null, activity: null, heart: null, path: 'skip',
    place: 'edge', walked: false, laps: 0, breathRounds: 0, sunDone: false, boxDone: false,
    clearingOpen: false, openedBySettling: false, returned: false, returns: 0, noStars: false, noStory: false,
    inStars: false, restSets: 0, storySets: 0, storyStarted: false, storyToday: !!extra.storyToday, numberWentUp: false,
    grounded: false, ended: null,
  };
}
