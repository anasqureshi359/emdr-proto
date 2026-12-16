// Every word the app shows in the headset, in one place. This is the text the
// therapist reviews: tools/scripts-doc.mjs prints it as a document.
//
// The guide speaks every line. LINES lists what is said aloud for each line id; a
// recording saved as assets/voice/<id>.mp3 is played when its line comes up, and until a
// recording exists the line is shown in the speech bubble only. Where the bubble shows
// the user's own cue word, the spoken line says "your cue word" instead.

export const GUIDE_NAME = 'Lumi';

export const SCRIPT = {
  hints: {
    yesno: 'Trigger = YES        Grip = NO',
    hold: 'Take a moment first',
    next: 'Trigger = continue',
    leave: 'Trigger = leave',
    ratingEmpty: 'Thumbstick left or right, or A / X, to choose',
    ratingHeld: 'Thumbstick or A / X = change',
    rating: 'Thumbstick or A / X = change        Trigger = confirm',
    choiceEmpty: 'Thumbstick up or down, or A / X, to choose',
    choice: 'Thumbstick or A / X = move        Trigger = confirm',
    grounding: 'B or Y = stop and ground',
  },
  steps: ['Check-in', 'Breathing', 'Calm place', 'Bilateral sets', 'Closing'],
  welcome: {
    title: `Hi, I'm ${GUIDE_NAME}.`,
    body: ["I'll guide you through today's session. It takes about 8 minutes.", 'You can stop at any time: press B or Y.'],
  },
  start: {
    distress: 'How distressed are you right now?',
    calm: 'How calm do you feel right now?',
  },
  crisis: {
    lifeline: '988 Suicide and Crisis Lifeline: call or text 988 (US)',
    emergency: 'Emergency: call 911',
  },
  sceneIn: { title: 'Here we go', body: 'The room around you fades out.' },
  breathing: {
    in: 'Breathe in',
    out: 'Breathe out',
    body: 'Breathe with me: in as I grow, out as I shrink.',
  },
  calmPlace: {
    invite: { title: 'Bring your calm place to mind', body: ['A real or imagined place where you feel calm.', 'Eyes open or closed, as you prefer.'] },
    sense: [
      'What do you see there?',
      'What do you hear?',
      'What do you feel on your skin?',
      'Where does the calm sit in your body?',
    ],
    senseBody: 'Take your time. The next prompt comes by itself.',
    cue: { title: 'Your cue word: "{cue}"', body: 'Say it once, slowly, while you stay with the place.' },
    round: { title: 'Say "{cue}"', body: 'Stay with your calm place for three slow breaths.' },
    set: { title: 'Follow me with your eyes', body: ['Keep your head still.', 'Hold your calm place and "{cue}".'] },
    annoyance: {
      title: 'Think of a minor annoyance',
      body: ['Something small and everyday, about 1 or 2 out of 10.', 'Nothing bigger than that. Notice it for a moment.'],
    },
    annoyanceRound: { title: 'Now say "{cue}"', body: 'Return to your calm place for three slow breaths.' },
    end: { title: 'Say "{cue}" once more', body: ['Notice how the place feels now.', 'Next: back to your real room.'] },
  },
  rest: { title: 'Rest', body: 'The next set starts when the bar fills.' },
  check: { title: 'How is it now?', options: ['Calmer', 'Same', 'Worse', 'Something upsetting came up'] },
  toRoom: { title: 'Back to your room', body: 'The scene is fading out.' },
  grounding: [
    ['Look around the real room', 'Name three things you can see.'],
    ['Listen', 'Name two things you can hear.'],
    ['Feel', 'Press your feet into the floor and your hands onto your thighs.'],
    ['Breathe', 'Breathe out slowly three times.'],
    ['Here and now', 'Say today\'s date and where you are.'],
  ],
  reorient: [
    ['Back in the room', 'Name three things you can see in the room.'],
    ['Feet on the floor', 'Feel your feet on the floor.'],
    ['Stretch', 'Stretch your arms and shoulders.'],
  ],
  closing: {
    distress: 'How distressed are you now?',
    calm: 'How calm do you feel now?',
    result: { title: 'Before and after', thanks: 'Thank you for practising today.', onlyAfter: 'There is no "before" rating, because the session stopped during check-in.' },
    contact: { title: 'Your distress is high', next: 'Next: one more round of grounding.' },
    body: { title: 'Body check', body: 'Dizzy, nauseous, eye strain, or feeling unreal?' },
    advice: { title: 'Rest first', body: ['Rest before driving or doing anything demanding.', 'Leave the headset off until the symptoms have gone.'] },
    realOrTest: { title: 'Was that real, or a test of the app?', flagged: 'This session was flagged: {triggers}.', pause: 'A real stop pauses the app for 4 hours. A test does not.' },
    done: { title: 'Session saved', flagged: 'This session was flagged for your therapist.', test: 'Flagged, and marked as a test.', clean: 'Nothing was flagged.', off: 'Take the headset off.' },
  },
  scales: { distress: ['none', 'the most'], calm: ['not at all', 'completely'] },
  triggers: {
    'grounding-button': 'the grounding button',
    'upsetting': 'something upsetting came up',
    'worse-twice': 'worse twice',
    'closing-distress': 'high closing distress',
    'body-check': 'the body check',
    'crisis': 'the crisis card',
  },
};

/**
 * What the guide says aloud, by line id, in the order the lines come up.
 * Each id is also the name of its recording: assets/voice/<id>.mp3.
 */
export const LINES = [
  ['welcome', `Hi, I'm ${GUIDE_NAME}. I'll guide you through today's session. It takes about eight minutes. You can stop at any time by pressing B or Y.`],
  ['start-distress', 'How distressed are you right now? Zero is none, ten is the most.'],
  ['start-calm', 'How calm do you feel right now? Zero is not at all, ten is completely.'],
  ['breathing', 'Breathe with me. In as I grow, out as I shrink.'],
  ['calm-invite', 'Bring your calm place to mind. A real or imagined place where you feel calm. Eyes open or closed, as you prefer.'],
  ['calm-sense-1', 'What do you see there?'],
  ['calm-sense-2', 'What do you hear?'],
  ['calm-sense-3', 'What do you feel on your skin?'],
  ['calm-sense-4', 'Where does the calm sit in your body?'],
  ['calm-cue', 'Say your cue word once, slowly, while you stay with the place.'],
  ['set', 'Follow me with your eyes, and keep your head still.'],
  ['round', 'Say your cue word. Stay with your calm place for three slow breaths.'],
  ['check', 'How is it now?'],
  ['rest', 'Rest.'],
  ['annoyance', 'Think of a minor annoyance. Something small and everyday, about one or two out of ten. Nothing bigger than that. Notice it for a moment.'],
  ['annoyance-round', 'Now say your cue word. Return to your calm place for three slow breaths.'],
  ['calm-end', 'Say your cue word once more. Notice how the place feels now. Next, back to your real room.'],
  ['to-room', 'Back to your room.'],
  ['reorient-1', 'Name three things you can see in the room.'],
  ['reorient-2', 'Feel your feet on the floor.'],
  ['reorient-3', 'Stretch your arms and shoulders.'],
  ['close-distress', 'How distressed are you now?'],
  ['close-calm', 'How calm do you feel now?'],
  ['result', 'Here is how you rated yourself before and after. Thank you for practising today.'],
  ['body', 'Body check. Are you dizzy, nauseous, or feeling eye strain, or do you feel unreal?'],
  ['advice', 'Rest first. Rest before driving or doing anything demanding. Leave the headset off until the symptoms have gone.'],
  ['contact', 'Your distress is high. Your therapist\'s details are on the screen. Next, one more round of grounding.'],
  ['done', 'Your session is saved. Take the headset off.'],
  ['grounding-1', 'Look around the real room. Name three things you can see.'],
  ['grounding-2', 'Listen. Name two things you can hear.'],
  ['grounding-3', 'Press your feet into the floor and your hands onto your thighs.'],
  ['grounding-4', 'Breathe out slowly three times.'],
  ['grounding-5', 'Say today\'s date and where you are.'],
];
export const LINE_IDS = LINES.map((l) => l[0]);

/** Lines that must fit a timed step: the longest a recording of each may run, in seconds. */
export const LINE_MAX_SECONDS = {
  'calm-sense-1': 8, 'calm-sense-2': 8, 'calm-sense-3': 8, 'calm-sense-4': 8,
  'set': 3, 'rest': 2, 'to-room': 2, 'breathing': 6,
};
