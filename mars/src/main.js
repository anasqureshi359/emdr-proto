// The page: settings, starting a session in the headset or as a preview, sound, speech and
// the saved records. The session itself lives in core/ and the picture in view.js.

import { normalizeConfig, STORY_APPROVED } from './core/config.js';
import { createRunner } from './core/runner.js';
import { CHANGES, SENSOR_LINES, LINES } from './core/script.js';
import { createView } from './view.js';
import { createAudio } from './audio.js';
import { createSpeech } from './speech.js';

const VERSION = 'mars-prototype 0.5';
const $ = (id) => document.getElementById(id);
const errText = (e) => String((e && e.message) || e);

const problems = [];
function problem(text) {
  if (problems.includes(text)) return;
  problems.push(text);
  const box = $('problems');
  box.hidden = false;
  box.textContent = '';
  for (const p of problems.slice(-4)) { const d = document.createElement('p'); d.textContent = p; box.appendChild(d); }
}

// ---------------------------------------------------------------------------------------------
// Saved settings and records (this device only)
// ---------------------------------------------------------------------------------------------

const mem = {};
const store = {
  get(key, fallback) {
    try { const v = localStorage.getItem(key); return v === null ? (key in mem ? mem[key] : fallback) : JSON.parse(v); } catch (e) { return key in mem ? mem[key] : fallback; }
  },
  set(key, value) {
    mem[key] = value;
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
  },
};
const records = () => store.get('mars.records', []);

function readForm() {
  return normalizeConfig({
    name: $('fName').value,
    start: $('fStart').value,
    sound: $('fSound').value !== 'off',
    speech: $('fSpeech').value === 'on',
  });
}

function fillForm() {
  const c = normalizeConfig(store.get('mars.config', {}));
  $('fName').value = c.name;
  $('fStart').value = c.start;
  $('fSound').value = c.sound ? 'on' : 'off';
  $('fSpeech').value = c.speech ? 'on' : 'off';
}

// ---------------------------------------------------------------------------------------------
// The running session
// ---------------------------------------------------------------------------------------------

const audio = createAudio({ onProblem: problem });
let runner = null;
let cfg = null;
let mode = null;            // 'xr' | 'preview'
let scale = 1;
let runBase = 0;
let wallBase = 0;
let sceneNow = null;
let lastAmb = 0;
let endTimer = null;
let shownLine = '';
let askWasOpen = false;
const fps = { n: 0, t0: 0, list: [] };

const clock = () => runBase + (performance.now() - wallBase) * scale;
function setScale(s) {
  runBase = clock();
  wallBase = performance.now();
  scale = s;
  if (s !== 1) audio.stopVoice();
}

const speech = createSpeech({
  onText: (text) => { if (runner && !runner.ended) runner.input('speech', text, clock()); },
  onState: (s, detail) => { if (s === 'error' && detail && detail !== 'no-speech' && detail !== 'aborted') problem('speech: ' + detail); },
});

function saveRecord(rec) {
  if (!cfg || !cfg.saveRecord) return;
  const all = records().filter((r) => r.startedAt !== rec.startedAt);
  const copy = JSON.parse(JSON.stringify(rec));
  copy.version = VERSION;
  copy.mode = mode;
  if (fps.list.length) copy.frameRate = { average: Math.round((fps.list.reduce((a, b) => a + b, 0) / fps.list.length) * 10) / 10, lowest: Math.min(...fps.list) };
  all.push(copy);
  if (!store.set('mars.records', all.slice(-200))) problem('The record could not be saved on this device.');
  renderRecords();
}

function handle(effects, now) {
  for (const e of effects) {
    if (e.type === 'voice') { if (scale === 1 && cfg.voice) audio.playClips(e.clips, now); }
    else if (e.type === 'voice-stop') audio.stopVoice();
    else if (e.type === 'scene') { sceneNow = e.scene; view.applyScene(e.changes, e.scene, e.ms === null ? null : e.ms / scale); }
    else if (e.type === 'save') saveRecord(runner.record);
    else if (e.type === 'end') {
      if (!endTimer) endTimer = setTimeout(() => { endTimer = null; view.end(); }, mode === 'xr' ? 3500 : 1500);
    }
  }
}

function frame(dt) {
  if (!runner) return null;
  const now = clock();
  handle(runner.tick(now), now);
  const v = runner.view(now);
  v.timeScale = scale;
  const open = !!(v.bubble && v.bubble.ask && v.bubble.ask.open);
  if (open && !askWasOpen) view.resetGesture();   // only head movement after the question counts
  askWasOpen = open;
  const wall = performance.now();
  if (wall - lastAmb > 250 && sceneNow) {
    lastAmb = wall;
    audio.setAmbience({ on: cfg.sound && scale === 1, tod: sceneNow.tod, place: sceneNow.place, birds: sceneNow.birds, steps: sceneNow.steps, moving: view.speed > 0.25, pace: sceneNow.pace, quiet: sceneNow.quiet, soft: sceneNow.soft, visor: sceneNow.visor });
    if (mode === 'preview') {
      const text = v.bubble && v.bubble.text ? `${v.bubble.line}: ${v.bubble.text}` : v.stars.set ? `Star set: pass ${v.stars.pass} of ${v.stars.passes}` : '(quiet)';
      const line = `${v.section} · minute ${v.minutes.toFixed(1)} · ${text}`;
      if (line !== shownLine) { shownLine = line; $('nowLine').textContent = line; }
      $('stageLabel').hidden = sceneNow.visor === 'on';
    }
  }
  if (mode === 'xr' && view.visible) {
    fps.n += 1;
    if (!fps.t0) fps.t0 = wall;
    if (wall - fps.t0 >= 5000) { fps.list.push(Math.round((fps.n / (wall - fps.t0)) * 10000) / 10); fps.n = 0; fps.t0 = wall; }
  }
  return v;
}

const view = createView({
  onInput: (kind, value) => { if (runner && !runner.ended) runner.input(kind, value, clock()); },
  frame,
  onVisibility: (state) => {
    if (!runner) return;
    if (state === 'visible') runner.unfreeze(clock()); else runner.freeze(clock());
  },
  onEnd: () => {
    if (runner && !runner.ended) handle(runner.end(mode === 'xr' ? 'left-headset-view' : 'preview-ended', clock()), clock());
    audio.stopVoice();
    audio.setAmbience({ on: false, visor: 'clear' });
    speech.stop();
    if (endTimer) { clearTimeout(endTimer); endTimer = null; }
    const rec = runner ? runner.record : null;
    $('startNote').textContent = rec ? `Session over: ${rec.ended}. First number ${rec.first === null ? 'none' : rec.first}, last ${rec.last === null ? 'none' : rec.last}, ${rec.minutes} minutes.` : '';
    $('previewSection').hidden = true;
    $('bStart').disabled = !env.xr;
    $('bPreview').disabled = false;
    mode = null;
    runner = null;
  },
  onProblem: problem,
});

function newRunner() {
  cfg = readForm();
  store.set('mars.config', { name: cfg.name, start: cfg.start, sound: cfg.sound, speech: cfg.speech });
  const today = new Date().toDateString();
  const storyToday = records().some((r) => r.storyChosen && r.startedAt && new Date(r.startedAt).toDateString() === today);
  runBase = 0;
  wallBase = performance.now();
  scale = 1;
  sceneNow = null;
  shownLine = '';
  fps.n = 0; fps.t0 = 0; fps.list = [];
  runner = createRunner({ config: cfg, now: clock(), clipSeconds: audio.voiceLoaded ? (key) => audio.clipSeconds(key) : null, context: { storyToday }, date: new Date().toISOString() });
}

async function startHeadset() {
  if (mode) return;
  $('startNote').textContent = '';
  let session;
  audio.unlock();   // sound and the headset view both have to start from the button press itself
  try {
    session = await navigator.xr.requestSession(env.ar ? 'immersive-ar' : 'immersive-vr', { optionalFeatures: ['local-floor'] });
  } catch (e) {
    $('startNote').textContent = 'The headset view did not start: ' + errText(e);
    return;
  }
  mode = 'xr';
  $('bStart').disabled = true;
  $('bPreview').disabled = true;
  newRunner();
  try {
    const info = await view.begin(session, { renderScale: cfg.renderScale, starAzimuthDeg: cfg.starAzimuthDeg, starElevationDeg: cfg.starElevationDeg, walkSpeed: cfg.walkSpeed, panorama });
    runner.record.device = { ...info, userAgent: navigator.userAgent, voiceClips: audio.clipCount };
    wallBase = performance.now();
    if (cfg.speech) speech.start();
  } catch (e) {
    problem('Could not start: ' + errText(e));
    try { session.end(); } catch (e2) { /* ignore */ }
  }
}

function startPreview(opts = {}) {
  if (mode) return;
  audio.unlock();
  mode = 'preview';
  $('bStart').disabled = true;
  $('bPreview').disabled = true;
  $('previewSection').hidden = false;
  $('fSpeed').value = '1';
  newRunner();
  if (opts.config) { cfg = { ...cfg, ...opts.config }; runner = createRunner({ config: cfg, now: clock(), clipSeconds: audio.voiceLoaded ? (key) => audio.clipSeconds(key) : null, date: new Date().toISOString() }); }
  view.beginPreview($('stage'), { starAzimuthDeg: cfg.starAzimuthDeg, starElevationDeg: cfg.starElevationDeg, walkSpeed: cfg.walkSpeed, panorama });
  if (cfg.speech) speech.start();
  if (!opts.quiet) $('previewSection').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ---------------------------------------------------------------------------------------------
// Records on the page
// ---------------------------------------------------------------------------------------------

const ENDED = {
  finished: 'Finished', stopped: 'Stopped early', grounded: 'Grounded in the room', 'not-safe': 'Not somewhere safe', 'needs-help': 'Needed help',
  'headset-off': 'Headset taken off', 'left-headset-view': 'Left the headset view', 'preview-ended': 'Preview ended', crisis: 'Crisis line shown',
};

function renderRecords() {
  const body = $('recBody');
  const all = records();
  body.textContent = '';
  if (!all.length) { body.innerHTML = '<tr><td colspan="9">No sessions yet.</td></tr>'; return; }
  for (const r of all.slice().reverse()) {
    const tr = document.createElement('tr');
    const cell = (text) => { const td = document.createElement('td'); td.textContent = text; tr.appendChild(td); return td; };
    const when = r.startedAt ? new Date(r.startedAt) : null;
    cell((when ? when.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '') + (r.mode === 'preview' ? ' (preview)' : ''));
    cell(r.first === null || r.first === undefined ? 'missing' : String(r.first));
    cell(r.last === null || r.last === undefined ? 'missing' : String(r.last));
    cell(String(r.laps || 0));
    cell(String((r.restSets || 0) + (r.storySets || 0)));
    cell(r.minutes === null ? '' : String(r.minutes));
    cell(ENDED[r.ended] || r.ended || '');
    for (const key of ['nextDay', 'oneWeek']) {
      const td = cell('');
      const inp = document.createElement('input');
      inp.type = 'number';
      inp.min = '1';
      inp.max = '10';
      inp.className = 'small';
      inp.setAttribute('aria-label', (key === 'nextDay' ? 'Number the next day' : 'Number one week later'));
      inp.value = r.followUp && r.followUp[key] !== null && r.followUp[key] !== undefined ? r.followUp[key] : '';
      inp.addEventListener('change', () => {
        const n = Math.round(Number(inp.value));
        const val = inp.value === '' || !(n >= 1 && n <= 10) ? null : n;
        inp.value = val === null ? '' : String(val);
        const list = records();
        const mine = list.find((x) => x.startedAt === r.startedAt);
        if (mine) { mine.followUp = { nextDay: null, oneWeek: null, ...(mine.followUp || {}), [key]: val }; store.set('mars.records', list); }
      });
      td.appendChild(inp);
    }
    body.appendChild(tr);
  }
}

function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

function csv() {
  const rows = [['session_started', 'mode', 'seconds', 'section', 'line', 'number', 'first', 'last', 'ended', 'minutes', 'laps', 'rest_sets', 'distress_returns', 'next_day', 'one_week']];
  const q = (v) => (v === null || v === undefined ? '' : /[",\n]/.test(String(v)) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v));
  for (const r of records()) {
    const tail = [r.first, r.last, r.ended, r.minutes, r.laps, r.restSets, (r.distress || []).length, r.followUp ? r.followUp.nextDay : '', r.followUp ? r.followUp.oneWeek : ''];
    if (!r.numbers || !r.numbers.length) rows.push([r.startedAt, r.mode, '', '', '', '', ...tail]);
    for (const n of r.numbers || []) rows.push([r.startedAt, r.mode, n.t, n.section, n.line, n.n, ...tail]);
  }
  return rows.map((r) => r.map(q).join(',')).join('\n') + '\n';
}

// ---------------------------------------------------------------------------------------------
// Page setup
// ---------------------------------------------------------------------------------------------

const env = { xr: false, ar: false };

// The forest edge (welcome and breathing) is a 360-degree photo, made with an image model from this
// app's own built scene so the path, the gap for the sun and the creek sit where the session expects.
// ?pano=off shows the built scene instead. For trying other pictures: ?pano=<name> shows pano/<name>.jpg,
// and ?pano=<https address> a picture kept on one of the image hosts listed here.
const DEFAULT_PANO = 'pano/forest-edge-dawn.jpg';
const PANO_HOSTS = ['d2ol7oe51mr4n9.cloudfront.net', 'd8j0ntlcm91z4.cloudfront.net'];
const panoParam = new URLSearchParams(location.search).get('pano') || '';
let panorama = DEFAULT_PANO;
let panoLabel = '';
if (panoParam.toLowerCase() === 'off') { panorama = null; panoLabel = 'off'; }
else if (/^[a-z0-9-]{1,24}$/i.test(panoParam)) { panorama = `pano/${panoParam.toLowerCase()}.jpg`; panoLabel = panoParam.toLowerCase(); }
else if (panoParam) {
  try {
    const u = new URL(panoParam);
    if (u.protocol === 'https:' && PANO_HOSTS.includes(u.hostname) && /\.(jpe?g|png)$/i.test(u.pathname)) { panorama = u.href; panoLabel = 'hosted picture'; }
  } catch (e) { /* not an address: keep the usual picture */ }
}
if (panorama) { const warm = new Image(); warm.crossOrigin = 'anonymous'; warm.src = panorama; }   // fetch it early, so it is ready when the session starts

async function checkHeadset() {
  const note = $('xrNote');
  if (!navigator.xr || !navigator.xr.isSessionSupported) { note.textContent = 'This browser has no headset view. Use the preview here, or open the page in the Quest browser.'; return; }
  const ask = (m) => Promise.race([navigator.xr.isSessionSupported(m).catch(() => false), new Promise((r) => setTimeout(() => r(false), 3000))]);
  env.ar = await ask('immersive-ar');
  env.xr = env.ar || await ask('immersive-vr');
  $('bStart').disabled = !env.xr || !!mode;
  note.textContent = env.ar ? 'Headset ready. "Clearing the view" shows your real room.' : env.xr ? 'Headset ready, without passthrough: a cleared view will be dark.' : 'This browser has no headset view. Use the preview here, or open the page in the Quest browser.';
}

function listDifferences() {
  const ul = $('diffList');
  const add = (text) => { const li = document.createElement('li'); li.textContent = text; ul.appendChild(li); };
  add('No body sensors. Every decision uses the 1 to 10 number alone, as the script allows. The lines that report heart rate and breathing are left out (' + SENSOR_LINES.join(', ') + ').');
  add(STORY_APPROVED ? 'The story section is on.' : 'Section 8, story stars, is built and switched off. It stays off until the EMDR specialist approves it.');
  add('The voice is computer-made for now, so it never says the person’s name. The name shows in the text.');
  add('Without sensors the voice cannot tell that distress is easing, so it asks for the number after the slow breaths (D2).');
  add('The session heads for the walk back after 45 minutes.');
  if (panorama) add('The forest edge is a 360-degree photo made with an image model, so the path is in view from the start and does not appear when the voice mentions it. The walk and the clearing are still the built scene.');
  for (const [where, what, why] of CHANGES) add(`${where}: ${what} ${why}`);
}

function wire() {
  fillForm();
  listDifferences();
  renderRecords();
  $('version').textContent = `${VERSION} · ${Object.keys(LINES).length} script lines` + (panoLabel ? ` · photo backdrop: ${panoLabel}` : '');
  $('bStart').addEventListener('click', startHeadset);
  $('bPreview').addEventListener('click', () => startPreview());
  $('bEndPreview').addEventListener('click', () => view.end());
  $('fSpeed').addEventListener('change', () => setScale(Number($('fSpeed').value) || 1));
  for (const b of document.querySelectorAll('[data-in]')) {
    b.addEventListener('click', () => { if (runner && !runner.ended) runner.input(b.dataset.in, b.dataset.v ? Number(b.dataset.v) : null, clock()); });
  }
  window.addEventListener('keydown', (e) => {
    if (mode !== 'preview' || !runner || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    const map = { Enter: ['primary'], n: ['secondary'], ArrowLeft: ['stickX', -1], ArrowRight: ['stickX', 1], ArrowUp: ['stickY', -1], ArrowDown: ['stickY', 1], p: ['pause'] };
    const m = map[e.key];
    if (m) { e.preventDefault(); runner.input(m[0], m[1] === undefined ? null : m[1], clock()); }
  });
  $('bJson').addEventListener('click', () => download('mars-records.json', JSON.stringify({ exported: new Date().toISOString(), version: VERSION, records: records() }, null, 2), 'application/json'));
  $('bCsv').addEventListener('click', () => download('mars-numbers.csv', csv(), 'text/csv'));
  $('bClear').addEventListener('click', () => {
    const note = $('recNote');
    if ($('bClear').dataset.sure !== '1') { $('bClear').dataset.sure = '1'; $('bClear').textContent = 'Press again to delete all records'; return; }
    store.set('mars.records', []);
    $('bClear').dataset.sure = '';
    $('bClear').textContent = 'Delete all records';
    note.textContent = 'All records deleted.';
    renderRecords();
  });
  $('bSpeechTest').addEventListener('click', () => {
    const note = $('speechNote');
    const heard = [];
    const t = createSpeech({
      onText: (text) => { heard.push(text.trim()); note.textContent = 'Heard: “' + heard.join(' / ') + '”. Spoken answers should work.'; },
      onState: (s, d) => {
        if (s === 'unsupported') note.textContent = 'This browser does not offer speech recognition. Keep spoken answers off.';
        else if (s === 'listening') note.textContent = 'Listening for 10 seconds. Say “continue”, “pause” or a number.';
        else if (s === 'error') note.textContent = 'The microphone test did not work (' + d + '). Keep spoken answers off.';
      },
    });
    if (t.start()) setTimeout(() => { t.stop(); if (!heard.length && note.textContent.startsWith('Listening')) note.textContent = 'Nothing was heard. Keep spoken answers off.'; }, 10000);
  });
  audio.loadVoice('voice/', (k) => { $('voiceNote').textContent = `Loading Lumi’s voice… ${Math.round(k * 100)}%`; }).then((n) => {
    $('voiceNote').textContent = n ? `Lumi’s voice is ready (${n} clips, computer-made).` : 'Lumi’s voice did not load. The session still works, with the words in the bubble only.';
  });
  checkHeadset();
}

wire();

// For automated checks.
window.__mars = {
  version: VERSION,
  startPreview,
  get runner() { return runner; },
  get view() { return view; },
  get audio() { return audio; },
  get mode() { return mode; },
  setScale,
  clock,
  input: (kind, value) => (runner ? runner.input(kind, value, clock()) : false),
  state: () => (runner ? { section: runner.section, current: runner.current, ended: runner.ended, scene: runner.scene, view: runner.view(clock()), info: view.info, record: runner.record } : null),
};
