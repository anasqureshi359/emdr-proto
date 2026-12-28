# Script rules and the tests that cover them

MARS voice script, version 20. Tests are in `test/core.test.js` and `test/flow.test.js`.
Every rule below was also checked by changing it and confirming a test fails (53 changes, all caught).

| Rule in the script | Where it lives | Test |
| --- | --- | --- |
| Section 8 needs the specialist's approval | `config.js` STORY_APPROVED | the story section is switched off in this build; the story section never plays in this build |
| The two stars: left first, 12 passes, 1.5 s a side, soft swell, never more than 3 flashes a second | `timeline.js`, `config.js` | a star set: left first…; each star set is 12 passes…; the limits themselves |
| Left and right are heard on their own side, everything else centred | `script.js` S4, S5 | the words left and right come from their own side |
| Sun breathing: in 4, out 6, five breaths | `script.js` B3 to B5, `flow.js` | sun breathing counts one word a second; sun breathing is five breaths |
| Box breathing: 4-4-4-4, seven rounds | `script.js` K3 to K5 | box breathing is four equal sides; box breathing is seven rounds |
| First route: 5 or above starts with the sun, otherwise the walk; no answer goes to B1 | `flow.js` intro | a start below 5…; no answer to the first number… |
| Handed over: W4 to W7 skipped | `flow.js` intro | handed over by a helper |
| Not safe: W5 and the session ends | `flow.js` intro | not somewhere safe |
| Hurt or not sure: W7, view clear, voice stays | `flow.js` helpLoop | hurt, or not sure |
| No answer: X5, then follow my voice (V lines), then the walk | `flow.js` ask, followVoice | no answer to a welcome question; a later question with no answer; follow my voice: no answer about being hurt |
| Better, steady, higher (R2 to R4) | `rules.js` compare | score rules: better, higher, steady; a full session… |
| After three breathing rounds, R6 | `flow.js` breathing | after three rounds of breathing |
| Clearing opens on the score: down 1 or more, or 3 or below; never because time ran out | `rules.js` clearingOpens, `flow.js` walk | score rules: the clearing…; the clearing opens only when…; a number of 3 or below… |
| F8 after three extra laps | `flow.js` walk | the clearing opens only when the number has come down |
| Walk longer keeps the clearing open | `flow.js` walk | walk a little longer |
| Someone else's pain: C9 and F3 | `flow.js` | carrying it for someone else |
| Not comfortable with the stars: still sky or breathing | `flow.js` clearing | not comfortable with the stars |
| Enough: R2 to R4 without asking the number again | `flow.js` restSets | enough after the first set |
| Distress setting (score part): up 2 or more, at any check | `rules.js` isDistress, `flow.js` | distress during the stars; distress before the stars |
| After the second return the stars do not come back; E1 and E5 | `flow.js` distress | after the second return to the walk |
| Not easing after about 2 minutes: X3, X4, then E5, E7, E10 | `flow.js` distress, ground | not easing after two minutes of breathing |
| Story setting: every condition | `rules.js` storyAllowed, `flow.js` story | score rules: the story setting…; (for a later build) with approval…; after distress the story is not offered again |
| Closing line: E2 lower, E4 same, E5 at 7 or above or higher | `rules.js` endingLine | score rules: which closing line; the closing line follows the numbers |
| The number is asked before saying how far they have come | `flow.js` back | not comfortable with the stars (still sky) |
| Pause: view clear, voice only, breathing; continue returns to the same place | `flow.js` pauseFlow, `runner.js` | pause from anywhere; pause: sit quietly, more breaths, and stop |
| Stop: view clears at once; E5 if 7 or above; E7, E8, E10 | `flow.js` stopFlow | stop from anywhere; stop with a last number of 7 or above |
| The woods don't feel right: back to the sun, B3, check-in, wrap-up | `flow.js` edge | the woods don't feel right |
| Any mention of self-harm: X8, 988 shown, no resume; nothing said is stored | `runner.js`, `flow.js` crisisFlow | speech: any mention of self-harm |
| Flashback words: X9, then the room (X3) | `runner.js`, `flow.js` recover | speech: "it's happening again" |
| Head following the stars: S6 once a set | `runner.js` | the head following the stars |
| Session record: every number with time and section; missing stays missing | `runner.js` | the session record |
| Build safeguard: session time cap | `runner.js`, `flow.js` | when the session time runs out |
| Build safeguard: headset off holds the session; a long absence ends it | `runner.js` | headset off |
| Build safeguard: answers are not taken while the question is spoken | `runner.js` | answers are not taken while the question is still being spoken |
| No line promises a body reading | `script.js` | no line that needs body sensors is in the build |
| Nod and shake | `gesture.js` | head gestures (three tests) |

Checked in an emulated Quest 3 (IWER with headless Chrome), not on the headset: passthrough fade
in and out with alpha following, trigger, grip, thumbstick, a nod, A to pause, a short and a long
press of B or Y, the walk stopping at the bench, the stars' place in the sky (24 degrees to each
side, 17 degrees up) and that they stay put when the head turns, 12 left and 12 right in a set,
headset off and on, and the record being saved when the headset view is closed from outside.
