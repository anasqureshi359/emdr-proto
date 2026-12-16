# Rules and the tests that cover them

Unit tests are in `test/machine.test.js` and `test/eligibility.test.js` (`npm test`). The emulated-headset checks drive the built page through an emulated Quest 3 passthrough session with emulated controllers, and read back the drawn frame (colour, alpha, the guide's position); they are run by hand during development and are not part of `npm test`.

Version 0.4 follows the therapist's review of December 16, 2026: the screening questions before a session, the grounding-only route for a high start rating, the exercise menu and the engine test were removed, and bilateral sets were switched on at 12 passes.

| Rule | Unit tests | Emulated headset |
| --- | --- | --- |
| One guided session in a fixed order | one guided session: welcome, two ratings, breathing, calm place, three sets, closure, before and after | The whole session in the quiet room |
| Check-in asks only the two ratings; no scene loads before it is done | check-in asks only how the user feels right now | Welcome is drawn in the real room (alpha 0) |
| A high start rating does not divert the session | a high start rating does not divert the session (7, 9 and 10) | |
| A start rating cannot be confirmed for its first 2 seconds | cannot be confirmed until 2 seconds; paused time does not count; held rating shows the hold; cannot be switched off or shortened | Buttons hammered through check-in: no rating confirmed in under 2 s |
| Grounding button, from any screen | at once during check-in; in the scene; during closure; no effect on the final screen; sweep "grounding button" from every state | B during a set |
| Grounding steps cannot be skipped | each grounding step stays up for the minimum reading time | |
| "Something upsetting came up" | stops the session and flags it; sweep at every check | |
| "Worse" once ends bilateral sets; "worse" twice stops the session | "worse" after a set; "worse" a second time | |
| Closing distress at 7, or 2 points above the start: flagged, therapist details and 988, one more round of grounding | at the threshold; 2 above baseline; 1 above is not flagged | |
| Before and after | the closing screen shows both pairs of ratings; no "before" for a session stopped in check-in | Shown in the full session; ratings saved |
| Positive body check | shows rest advice and flags the session | |
| Session time cap | a running set finishes, then closure with no check and no new step; left waiting past the cap; sweep "session cap reached" | |
| Frame rate under 72 fps, or an uncaught error | fault in the scene; fault during check-in; sweeps "frame-rate fault" and "uncaught error" | Slow frames in check-in are recorded; slow frames in the scene lead to closure |
| Headset taken off | in the scene leads to closure; during check-in restarts check-in; sweep "headset off and on" | Hidden then visible during breathing |
| System menu pauses the clock and input | system menu (blurred, not hidden); system menu during a set | Paused and resumed during a set |
| Session closed from outside | saved as incomplete | Saved as ended early; page asks real or test |
| Browser closed or crashed mid-session | | Reload during a set: recovered as ended early |
| Real or test | asked for flagged sessions in the testing profile; final profile treats a flag as real | "Test" answered in the headset: no pause |
| 4-hour pause after a real flagged session | blocks for 4 hours in the testing profile too; "test" adds no pause; cannot be configured away; unanswered blocks until answered | |
| Two flagged sessions in a row, or review overdue: bilateral sets lock | two real flags in a row; review older than 30 days; with sets locked the rounds use the cue word and the engine stays off | |
| Daily limit and gap (final profile); none while testing | one session a day; the gap; testing has no limit; break reminder; profile ends 14 days after the pilot starts | |
| Hard limits on settings | settings are forced inside their hard limits | |
| Ceilings: 1.0 passes a second, 12 passes, 4 sets, 30 degrees, 10 s rest | sweep of over 100,000 settings combinations through both checks; ceilings hold in a running session; the default of 12 passes is at the ceiling, not past it | Set 1 runs at 0.5 passes a second, 12 passes, 20 degrees |
| The rest between sets cannot be skipped | no button shortens the rest; sets at least 10 s apart | |
| Stimulation exists only inside a set | stimulation is off in every state except a running set; sweeps check it after every trigger and at the end of every session | |
| Grounding button during a set: light and tone off on the same press | grounding button during a set (four moments, lead-in included) | The guide stops being the light within two frames and glides home; scene fades to alpha 0; scene sound off |
| Headset off, a fault, or the session closing during a set | stimulation off, then closure | |
| Watchdogs: a set 20% over its length, or any timed step 5 s late | set watchdog (and just inside the margin); step watchdog | |
| Mild-annoyance step: once, cue word only, skipped after a "worse" | runs once with the cue word only, even when a set is unused; skipped after a "worse" and when switched off | |
| Paced breathing: 4 s in, 6 s out, 2 minutes | timing of every breath; light fullest at the end of the in-breath; engine never switched on | The guide swells and shrinks at the centre |
| Calm place sequence | invite, four 10-second prompts, the cue word | Full session |
| Every word on screen comes from the scripts file | walks of the session compare each screen's text with the file | |
| Every spoken line has a recording id, and every id is used | every spoken line has a recording id, and every id is used by a screen | |
| The five lanterns only move forward | steps only move forward, and all are lit on the final screen | |
| No screen may stall or wait without progress | timed states move on by the clock alone; every waiting screen shows progress or a hint | |

Each rule was also checked by breaking it on purpose. For version 0.4, 43 deliberate changes to the logic (for example, "a high start rating diverts to grounding", "leaving a set does not switch stimulation off", "passes ceiling raised to 15" or "contact screen without the 988 line") each made at least one test fail.

Not covered yet, because they need the headset: everything in versions 0.3 and 0.4. That includes the guide's look and position, the fade on the real display, light and tone sync by ear and eye, frame rate with each scene loaded and at each render scale, the recorded voice (no recordings exist yet), the pulse channel (off by default), offline use and comfort runs. The app logs frame rate, tone lateness and the longest frame gap for every set, so a headset run fills most of these in.

The emulator renders too slowly for the frame-rate monitor, so the emulated tests set a page flag (`__SHELL_TEST_NO_FRAME_RATE_FAULT`) that switches the monitor off. The page shows a warning whenever that flag is set, and one emulated test runs with the monitor on.
