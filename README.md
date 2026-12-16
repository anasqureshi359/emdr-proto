# emdr-proto

Prototype work for a WebXR app that runs in the Meta Quest browser. Each build is one self-contained page, served by GitHub Pages.

| Path | What it is |
| --- | --- |
| `index.html` | Landing page with links to the builds |
| `app/` | The app: one guided session |
| `spike/` | Headset spike (build step 2) |

## The app (`app/`)

One guided session of about 8 minutes, led by a guide character:

1. Check-in: two ratings, distress and calm.
2. Paced breathing for 2 minutes.
3. Calm place: sense prompts and the cue word.
4. Three bilateral sets of 12 slow passes, light and tone, with a check after each.
5. Closure in the real room, with the same two ratings shown as before and after.

The guide is a small light that rests beside a speech bubble and is also the light the user breathes with and follows. Every line it speaks is fixed in the script; nothing is generated while the app runs.

- `src/core/` holds the session logic as pure code: `machine.js` (the session state machine), `eligibility.js` (the pause, caps and lock rules), `config.js` (defaults, hard limits and the ceilings on sets) and `scripts.js` (every word shown, and every line to record).
- `src/xr.js` is the headset view, `src/scenes.js` builds the two scenes and the guide, `src/audio.js` makes the tone and scene sound and plays recorded lines, `src/panel.js` draws the speech bubble, `src/store.js` keeps the log in IndexedDB on the device, and `src/main.js` wires the page.
- `test/` has 76 automated tests, at least one for every stop rule, plus a sweep that fires each trigger from every state.
- `TRACE.md` maps each rule to the tests that cover it.
- `tools/scripts-doc.mjs` prints the script and the recording list as a document.
- `assets/README.md` says how to replace the painted lakeshore with a licensed 360° photo.
- `assets/voice/` holds the guide's recordings: one `<line id>.mp3` per line, listed in `manifest.json`. A line with no recording is shown as text only.

```
cd app
npm install
npm test         # the session logic tests
npm run build    # writes app/index.html
```

The session log stays in the browser on the headset until it is downloaded from the page. Wording on every screen is a draft.

Version history:

- 0.4: one guided session with a guide; check-in reduced to two ratings; sets switched on at 12 passes; before-and-after screen; slots for recorded voice. Follows the therapist's review of December 16, 2026.
- 0.3: scenes, paced breathing, calm place, grounding as an exercise, the bilateral engine (locked in calm place), settings for scene, cue word, render scale and scene sound.
- 0.2: each check-in question takes no answer for its first 2 seconds; each session records its measured frame rate.
- 0.1: the safety shell.

## Headset spike (`spike/`)

Seven technical checks with no exercise content: passthrough fade, panorama size, haptics, tone separation, stored data, button mapping and getting results off the headset. Version 0.2 no longer waits for the browser to confirm a haptic pulse, which stalled version 0.1 on the Quest 3.

```
cd spike
npm install
npm run build    # writes spike/index.html
```
