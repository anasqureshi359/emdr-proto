// Every line the guide speaks, by the code used in the therapist's script (MARS voice script,
// version 20). This file is the single source for the words on screen and for the voice clips.
//
// A line is a list of parts:
//   'text'                      spoken text
//   5                           a silence, in seconds
//   { say, hold }               spoken text in a slot that lasts exactly `hold` seconds from its start
//   { hold, sun }               a silent slot (the sun keeps moving)
//   { count: [...], sun }       one word a second, for counted breathing
//   { say, star, gap | hold, pan }   a star shines while this is said; `pan` moves the voice to that side
//
// {name} is filled in on screen only. The voice clips leave the name out, because they are made
// ahead of time. {first}, {last}, {age}, {activity} and {day} have one clip for each value.
//
// Where the wording differs from version 20 it is listed in CHANGES, with the reason.

export const GUIDE_NAME = 'Lumi';

const grow = { sun: 'grow' };
const shrink = { sun: 'shrink' };
const big = { sun: 'big' };
const small = { sun: 'small' };
const IN4 = { count: ['Breathe in,', 'two,', 'three,', 'four.'], ...grow };
const OUT6 = { count: ['And out,', 'two,', 'three,', 'four,', 'five,', 'six.'], ...shrink };
const LET6 = { count: ['And let it out,', 'two,', 'three,', 'four,', 'five,', 'six.'], ...shrink };
const L = (say, extra) => ({ say, star: 'L', pan: -1, ...extra });
const R = (say, extra) => ({ say, star: 'R', pan: 1, ...extra });

export const LINES = {
  // 1. Welcome
  W1: ['Hi there. I’m glad you’re here. I’m Lumi, your guide. You don’t have to talk. Just follow my voice.'],
  W2: ['Take a breath with me now.', 'In.', 3, 'And out.', 4, 'Again. In.', 3, 'And out.', 4, 'Good. That’s all you have to do.'],
  W3: ['So, what should I call you?'],
  W4: ['It’s good to meet you, {name}. I just want to make sure you’re okay. You can nod or shake your head, or press the trigger for yes and the grip for no. Are you somewhere safe right now?'],
  W4s: ['It’s good to meet you, {name}. I just want to make sure you’re okay. You can say it, nod or shake your head, or press the trigger for yes and the grip for no. Are you somewhere safe right now?'],
  W5: ['Okay, let’s take care of that first. Take the headset off and get somewhere safe. If you’re in danger, call 911. I’ll be here when you’re ready.'],
  W6: ['And how is your body? Are you badly hurt, or do you have chest pain, trouble breathing, or a feeling you might pass out?'],
  W7: ['Thank you for telling me. You need more help than a headset can give, and you deserve it right away. Raise your hand if a responder is near. If you’re on your own, please call 911 now. I’ll stay with you. Just keep following my voice.'],
  W8: ['Okay, {name}, let’s get you comfortable. Go ahead and sit down if you aren’t already.', 5],
  W9: ['MARS meets you where you are. However you’re feeling right now is okay, and you don’t have to explain a thing. I’m not a person or a therapist, but I’ll be with you the whole way. We’ll start here and walk together, one step at a time, toward somewhere that feels a little better.'],
  W10: ['And you’re in charge the whole way. If anything feels like too much, press A or X to pause, and we’ll just breathe together. Choose continue when you’re ready to walk again. Hold B or Y to stop, and we’re done.'],
  W10s: ['And you’re in charge the whole way. If anything feels like too much, say “pause,” and we’ll just breathe together. Say “continue” when you’re ready to walk again. Say “stop,” and we’re done.'],

  // Follow my voice
  V1: ['If you’re finding it hard to speak just yet, no worries. Just follow my voice.'],
  V1n: ['If it’s hard to answer just yet, no worries. Just follow my voice.'],
  V2: ['Breathe in, now.', 3, 'And out.', 4, 'Good. In.', 3, 'And out.', 4, 'I’m with you.'],
  V3: ['That’s it. You’re following me. Just like that.', 'In.', 3, 'And out.', 4],
  V4: ['I’m still here. Listen for my voice. Let the air out, long and slow.', 5, 'Now let it come back in.', 3],
  V5: ['Good. Now press your feet down.', 3, 'Feel what’s holding you up.', 3, 'You’re doing it.'],
  V6: ['Nod if you can, or press the trigger for yes. Are you hurt, or is it hard to breathe?'],
  V7: ['Okay. Nod for me if you’re somewhere safe.'],
  V8: ['You need someone with you now. Raise your hand, or wave your arm, so they can see you. If you’re on your own and can reach a phone, call 911. I’m staying with you. Keep following my voice.'],
  V9: ['You’re doing so well. We’re going to take a walk now. You don’t have to do anything but follow my voice. If it’s ever too much, press A or X, and we’ll pause.'],

  // 2. Getting to know you
  G1: ['How old are you, {name}?'],
  G2: ['Thanks. And where are you right now? Home, work, somewhere else?'],
  G3: ['How active are you in a normal week? Very active, somewhat, or not very?'],
  G4: ['Do you have a heart condition, or take anything that changes your heart rate? Yes, no, or not sure is fine.'],
  G5: ['Okay, so you’re {age},', 'and you’re {activity}.', 'Did I get that right?'],
  G6: ['No problem at all. Which part should I fix?'],

  // 3. First check-in (the lines about heart and breathing readings need sensors and are not used)
  C2: ['On a scale of one to ten, how are you feeling? One is fine, and ten is really frightened. Any number is okay.'],
  C3: ['Is this about something that happened to you, or something you’ve been carrying for someone else? You can skip this one.'],
  C8: ['So that’s where we’re starting from. It’s not a test, and there’s nothing to pass. I’ll only ever compare you with you.'],
  C9: ['Taking in other people’s pain can settle in your own body. That’s real stress, and it counts.'],

  // Check-in after every section
  R1: ['Let’s see how you’re doing, {name}. If one is fine and ten is really frightened, what’s your number now?'],
  R2: ['Hey, good news. Your tension has come down since we started. Well done, {name}.'],
  R3: ['You’re holding steady, about the same as before. That’s okay. Some bodies take longer, and we’ve got time.'],
  R4: ['A little higher than before. That can happen. We’ll take it nice and slow. You can pause any time.'],
  R5: ['What feels right next? Sun breathing, box breathing, or a walk in the woods?'],
  R6: ['We’ve done plenty of breathing. Let’s try something different.'],

  // 4. Sun breathing: in for 4, out for 6
  B1: ['Let’s start with your breath, {name}. See the sun? When it grows, breathe in. When it shrinks, breathe out.', { hold: 4, ...grow }, { hold: 6, ...shrink }],
  B2: ['Keep it soft. These don’t have to be big breaths. If my count feels too long, go at your own pace.'],
  B3: [IN4, OUT6],
  B4: [{ say: 'In.', hold: 4, ...grow }, { say: 'And out.', hold: 6, ...shrink }],
  B5: ['Last one. Just you and the sun.', { hold: 4, ...grow }, { hold: 6, ...shrink }],
  B6: ['Now let your breath do whatever it wants.', 10],

  // 5. Box breathing: 4-4-4-4
  K1: ['This one is called box breathing, because it has four equal sides. Follow the sun, and I’ll count for you.'],
  K2: ['If holding your breath doesn’t feel good, skip that part and just keep breathing.'],
  K3: [IN4, { count: ['Hold,', 'two,', 'three,', 'four.'], ...big }, { count: ['Breathe out,', 'two,', 'three,', 'four.'], ...shrink }, { count: ['Hold,', 'two,', 'three,', 'four.'], ...small }],
  K4: [{ say: 'In.', hold: 4, ...grow }, { say: 'Hold.', hold: 4, ...big }, { say: 'Out.', hold: 4, ...shrink }, { say: 'Hold.', hold: 4, ...small }],
  K5: ['Last time around. Follow the sun.', { hold: 4, ...grow }, { hold: 4, ...big }, { hold: 4, ...shrink }, { hold: 4, ...small }],
  K6: ['And let it go. Breathe normally.', 10],

  // 6. Walk in the woods
  F1: ['Let’s take a walk, {name}. The path moves for you, so stay in your seat. You set the pace. If the woods don’t feel right, or you get dizzy, hold the grip button and we’ll go back to the sun.'],
  F1s: ['Let’s take a walk, {name}. The path moves for you, so stay in your seat. You set the pace. If the woods don’t feel right, or you get dizzy, just say so.'],
  F2: ['Here’s where we’re headed. Further along there’s a clearing, with a bench and two bright stars. Following those stars may help your mind start to work through what you’ve been through. We’ll get there once you’re feeling calmer. There’s no rush.', 5, 'For now, just follow the path and breathe normally.', 10],
  F3: ['You’ve been carrying things for other people. You can set them down while we walk.', 5],
  F4: ['As you go, look for three different colors. I’ll be quiet for a minute, but I’m still here.', 60],
  F5: ['Now listen. See if you can find three different sounds.', 60],
  F6: ['The clearing is still up ahead, and it’ll be there when your body is ready. No hurry. As your feet land, breathe in for four steps. Then out for six.', 60],
  F7: ['See that big tree? Imagine resting your hand on the bark. Is it rough or smooth? Warm or cool?', 30],
  F8: ['We’ve had a good long walk, and you’re doing fine. The clearing isn’t going anywhere. It can be today, or another day. Would you like to continue, pause, or stop?'],
  F9: ['You’re feeling calmer, {name}. Look up ahead.', 5, 'There’s the clearing, and a bench waiting for you. You’ve done well to get here. Would you like to sit down, or walk a little longer?'],

  // 7. The clearing: resting stars
  S1: ['Just sit for a moment.', 5, 'Now look up at the sky. The stars are coming out.', 5],
  S2: ['Do you see those two? They’re brighter than all the rest, like two North Stars. There’s one on your left, and one on your right.', 4],
  S3: ['They’re going to take turns shining. All you have to do is watch, and you can look away any time. It’s called bilateral stimulation, which is a fancy way of saying your eyes move from side to side. It may help your mind start to work through what happened, and you don’t have to think about it on purpose.'],
  S4: [L('Here goes the left one.', { gap: 2 }), R('Now the right.', { gap: 2 }), 'Let your eyes drift over to whichever star is shining.', L('Left.', { gap: 2 }), R('And right.', { gap: 2 })],
  S5: ['Let your head rest, as if the bench is holding it. Only your eyes need to travel.', L('Left.', { hold: 1.5 }), R('Right.', { hold: 1.5 }), L('Left.', { hold: 1.5 }), R('Right.', { hold: 1.5 }), 'That’s it.'],
  S6: ['Your head is coming along for the ride. That’s natural. Let it settle, and let just your eyes do the moving.'],
  S7: ['If you’ve lost the stars, no problem. Find the bright one on your left. We’ll start again from there.'],
  S8: ['How was that? Was it comfortable to follow?'],
  S9: ['No problem at all. We’ll let the stars be still. You can just sit and enjoy the sky, or go back to breathing. Which would you like?'],
  S10: ['Good. Keep following the stars, and let your thoughts come and go. If what happened drifts in, you can let it pass by. You don’t have to go looking for it.'],
  S11a: ['Rest your eyes.', 5, 'One is fine, ten is really frightened. What’s your number now?'],
  S11b: ['Would you like some more stars, or is that enough for now?'],
  S12: ['This time, think of a place where you feel at ease. It can be real or made up. Here come the stars.'],
  S13: ['One more. Notice any part of you that feels a little lighter or looser than before. If nothing does, that’s fine. Just follow the stars.'],

  // 8. Story stars. Built, and switched off until the EMDR specialist approves it (see config.js).
  T1: ['{name}, one quick question. Is there someone close by who could come and sit with you if you wanted them?'],
  T2: ['You’ve settled really well. If you feel ready, we can go through what happened, just in your own mind, while you watch the stars. You won’t have to say any of it out loud. Would you like to try, or leave it for another day?'],
  T3: ['You’re in charge here. You can pause or stop at any point. Imagine you’re seeing it from far away, like a movie on a small screen. You’re here on the bench. It’s over there.'],
  T4: ['Every story has a beginning, a middle, and an end. Start just before it happened. Follow the stars, and let the beginning go by.'],
  T4o: ['Every story has a beginning, a middle, and an end. Pick just one story you’ve been carrying. Start just before it happened. Follow the stars, and let the beginning go by.'],
  T5a: ['Okay, rest your eyes.', 5, 'From one to ten, what’s your number now?'],
  T5b: ['Would you like to continue, pause, or stop?'],
  T6: ['Pick up where you left off. What happened next?'],
  T7: ['Now the end. The moment you knew it was over, or that you were out of it. Follow the stars.'],
  T7o: ['Now the end. The moment that conversation ended. Follow the stars.'],
  T8: ['That’s enough of the story for today. It happened, and it isn’t happening now. You’re on the bench.', 5, 'Let’s finish with the quiet stars.'],
  T9: ['That’s a good answer. It can wait.'],

  // 9. Walk back
  E1: ['Let’s head back, {name}. Same path, at your pace.', 10],
  E2: ['When we started, you were at {first}.', 'Now you’re at {last}.', 'You led the way, and you did that. How are you feeling now, in your own words?'],
  E3: ['That’s so good to hear. Stay with that feeling for a moment, and take a nice easy breath.', 10],
  E4: ['Your body is still working hard, and that’s okay. You didn’t do anything wrong. It may just need more time, or some good company.'],
  E5: ['You’re still carrying a lot, and you don’t have to carry it alone. I’d love for you to be with someone right now. Who could you call or sit with?'],
  E6: ['This may come back. You might sleep badly, feel jumpy, or get pulled into it again. That doesn’t mean today didn’t count.'],
  E7: ['Please tell someone about today: a therapist, a doctor, or a peer or supervisor you trust. I can keep you company through a hard moment, but I can’t replace them. If you think about hurting yourself, call or text 988, day or night.'],
  E8: ['And give yourself a few minutes before you drive or go back on shift.'],
  E9: ['We can stop here, or do some more breathing. What would you like?'],
  E10: ['Okay, I’ll clear the view now. Look around the room, and feel your feet on the floor.', 5, 'Thank you for walking with me, {name}. Take good care of yourself.'],

  // When distress returns
  D1: ['{name}, I’m right here. I can see this is getting hard again, and that’s okay. Let’s leave the stars for now. Let me walk with you.'],
  D1n: ['{name}, I’m right here. I can see this is getting hard again, and that’s okay. Let’s leave this for now. Let me walk with you.'],
  D2: ['Let’s take some slow, deep breaths together.', { count: ['Breathe in,', 'two,', 'three,', 'four.'] }, { count: LET6.count }],
  D2r: [{ count: ['Breathe in,', 'two,', 'three,', 'four.'] }, { count: LET6.count }],
  D3: ['That’s it. Feel your feet, nice and steady. We’re just walking now. There’s nothing else you need to do.'],
  D4: ['Look, here’s our clearing again. We can just sit for a while, follow the stars, or finish here for today. What feels right to you?'],

  // 10. Any time
  X1: ['Okay, we’ve paused. Nothing to look at now, just my voice. Let’s take some slow, deep breaths together. If you’d rather sit quietly, that’s fine too.', 3],
  X2: ['Okay, we’ll stop here. Good for you for listening to yourself.'],
  X3: ['Let’s leave all of that there. Here’s your room.', 3, 'Press your feet into the floor.', 3, 'Now tell me five things you can see.', 20],
  X4: ['You’re here, and you’re with me. Is it easing, or is it still a lot?'],
  X5: ['{name}, are you still with me?'],
  X8: ['I’m really glad you told me. This is more than I can help with alone, and you deserve a person right now. Call or text 988. If you might act on it, call 911. Is there someone near you who can stay with you?'],
  X9: ['It can feel like it’s happening again. It’s a memory.', 'Today is {day}.', 'You’re sitting down, with a headset on, and I’m here.', 5, 'Look around the room with me.'],
  X10: [{ count: ['Breathe in slowly,', 'two,', 'three,', 'four.'] }, { count: LET6.count }],
  X11: ['Nice and easy. Would you like to continue the walk, take a few more breaths, or stop here?'],
};

/** Lines in version 20 that need body sensors. They are left out of this build. */
export const SENSOR_LINES = ['C1', 'C4', 'C5', 'C6', 'C7', 'L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7', 'L8', 'X6', 'X7'];

/** Where this build's wording differs from version 20, for the therapist to approve. */
export const CHANGES = [
  ['W1', '“I’m Lumi, your guide” in place of “I’m your guide, a voice in this headset.”', 'The guide keeps its name and its light.'],
  ['W4, V6', '“press the trigger for yes and the grip for no” in place of “press the button. Once for yes, twice for no.”', 'The Quest controllers have separate buttons.'],
  ['W10, V9, F1', 'Names the controller buttons for pause, continue and stop when speech is off.', 'The headset only listens when speech is switched on.'],
  ['V1', '“hard to answer” in place of “hard to speak” when speech is off.', 'Same reason.'],
  ['C3', '“You can skip this one” in place of “You can say ‘skip.’”', 'Same reason.'],
  ['F2', '“once you’re feeling calmer” in place of “once your heart and your breathing have settled.”', 'No sensors. The clearing opens on the 1 to 10 number alone.'],
  ['F9', '“You’re feeling calmer”, the wording version 20 gives for the score alone.', 'No sensors.'],
  ['R2', '“Your tension has come down”: the improved measure is always tension.', 'No sensors.'],
  ['S11, T5', 'Split in two: the number first, then the choice.', 'One answer at a time on the controller.'],
  ['All lines', 'The voice leaves out the person’s name. It shows in the text.', 'The clips are made ahead of time.'],
];

export const ACTIVITY = { very: 'very active', somewhat: 'somewhat active', notvery: 'not very active' };
export const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const AGE_MIN = 18;
export const AGE_MAX = 99;

const SMALL = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
export function numberWord(n) {
  if (n < 20) return SMALL[n] || 'zero';
  const t = Math.floor(n / 10);
  const u = n % 10;
  return u ? TENS[t] + '-' + SMALL[u] : TENS[t];
}

/** Takes {name} out of a sentence so that it still reads well. */
export function stripName(text) {
  let t = text.replace(/,\s*\{name\}([.?!,])/g, '$1');
  t = t.replace(/^\{name\},\s*(\w)/, (m, c) => c.toUpperCase());
  return t.replace(/\s*\{name\}/g, '');
}

/** The text shown in the bubble. vars: { name, first, last, age, activity, day } */
export function displayText(text, vars = {}) {
  let t = vars.name ? text.replace(/\{name\}/g, vars.name) : stripName(text);
  if (vars.name) t = t.replace(/^Okay, so you’re \{age\},/, `Okay, so you’re ${vars.name}, you’re {age},`);
  return t.replace(/\{(first|last|age|activity|day)\}/g, (m, k) => (vars[k] === undefined || vars[k] === null ? '…' : String(k === 'activity' ? ACTIVITY[vars[k]] || vars[k] : vars[k])));
}

/** The words the voice says for one piece of text: no name, numbers as words. */
export function voiceText(text, vars = {}) {
  const t = stripName(text).replace(/\{(first|last|age|activity|day)\}/g, (m, k) => {
    const v = vars[k];
    if (k === 'activity') return ACTIVITY[v] || String(v);
    if (k === 'day') return String(v);
    return numberWord(Number(v));
  });
  return t;
}

/** A stable file-safe key for a piece of voice text. */
export function clipKey(spoken) {
  let h = 2166136261;
  for (let i = 0; i < spoken.length; i++) { h ^= spoken.charCodeAt(i); h = Math.imul(h, 16777619); }
  const slug = spoken.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 28);
  return slug + '-' + (h >>> 0).toString(36);
}

function variantsFor(text) {
  const keys = [...text.matchAll(/\{(first|last|age|activity|day)\}/g)].map((m) => m[1]);
  if (!keys.length) return [{}];
  const k = keys[0];
  if (k === 'first' || k === 'last') return Array.from({ length: 10 }, (_, i) => ({ [k]: i + 1 }));
  if (k === 'age') return Array.from({ length: AGE_MAX - AGE_MIN + 1 }, (_, i) => ({ age: AGE_MIN + i }));
  if (k === 'activity') return Object.keys(ACTIVITY).map((a) => ({ activity: a }));
  return DAYS.map((d) => ({ day: d }));
}

/** Every distinct clip the voice needs: [{ key, text }]. Used to make and to check the voice pack. */
export function allClips() {
  const seen = new Map();
  const add = (text) => {
    for (const vars of variantsFor(text)) {
      const spoken = voiceText(text, vars);
      const key = clipKey(spoken);
      if (!seen.has(key)) seen.set(key, spoken);
    }
  };
  for (const parts of Object.values(LINES)) {
    for (const p of parts) {
      if (typeof p === 'string') add(p);
      else if (p && typeof p === 'object') {
        if (p.say) add(p.say);
        if (p.count) p.count.forEach(add);
      }
    }
  }
  return [...seen].map(([key, text]) => ({ key, text }));
}
