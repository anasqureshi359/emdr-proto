// Settings and the limits no setting can pass. Working values come from the "Settings for the
// software" table in MARS voice script version 20; the specialist confirms each one.

/** Section 8 (story stars) stays off until the EMDR specialist approves it. There is no switch for it in the app. */
export const STORY_APPROVED = false;

export const HARD = {
  sessionMinutesMax: 60,      // the session heads for the walk back when this runs out
  starSideSecondsMin: 0.5,    // 0.5 s a side is 2 flashes a second in total; the script's ceiling is 3
  passesMax: 12,
  restSetsMax: 3,
  storySetsMax: 6,
  returnsMax: 2,              // after the second return to the walk, the stars do not come back
  starAzimuthDegMax: 30,
  lapsBeforeAsking: 3,
  hiddenMinutesMax: 5,        // headset off for longer than this ends the session
};

export const DEFAULTS = {
  name: '',
  start: 'alone',             // 'alone' (the voice asks the safety questions) or 'handed' (a helper already did)
  speech: false,              // listen for spoken answers (experimental)
  sessionMinutes: 45,
  passes: 12,
  restSideSeconds: 1.5,
  storySideSeconds: 0.5,
  starAzimuthDeg: 24,
  starElevationDeg: 17,
  walkSpeed: 0.9,             // metres a second
  renderScale: 1,
  sound: true,
  voice: true,
  saveRecord: true,
};

const clamp = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };

export function cleanName(v) {
  return String(v == null ? '' : v).replace(/[^\p{L}\p{M}' -]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 24);
}

export function normalizeConfig(raw = {}) {
  const c = { ...DEFAULTS, ...raw };
  return {
    name: cleanName(c.name),
    start: c.start === 'handed' ? 'handed' : 'alone',
    speech: !!c.speech,
    sessionMinutes: clamp(c.sessionMinutes, 5, HARD.sessionMinutesMax, DEFAULTS.sessionMinutes),
    passes: Math.round(clamp(c.passes, 4, HARD.passesMax, DEFAULTS.passes)),
    restSideSeconds: clamp(c.restSideSeconds, 1, 3, DEFAULTS.restSideSeconds),
    storySideSeconds: clamp(c.storySideSeconds, HARD.starSideSecondsMin, 2, DEFAULTS.storySideSeconds),
    starAzimuthDeg: clamp(c.starAzimuthDeg, 10, HARD.starAzimuthDegMax, DEFAULTS.starAzimuthDeg),
    starElevationDeg: clamp(c.starElevationDeg, 5, 35, DEFAULTS.starElevationDeg),
    walkSpeed: clamp(c.walkSpeed, 0.3, 1.4, DEFAULTS.walkSpeed),
    renderScale: clamp(c.renderScale, 0.7, 1.5, 1),
    sound: c.sound !== false,
    voice: c.voice !== false,
    saveRecord: c.saveRecord !== false,
    storyApproved: STORY_APPROVED,   // never taken from saved settings
  };
}

/** The seconds one star stays lit, checked a second time where the stars are drawn. */
export function safeSide(seconds) {
  const n = Number(seconds);
  return Number.isFinite(n) ? Math.max(HARD.starSideSecondsMin, n) : 1.5;
}
