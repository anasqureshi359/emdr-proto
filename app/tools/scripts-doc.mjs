// Prints the guide's script as markdown for the therapist: every screen in order, then the
// numbered list of lines to record. Run with: node tools/scripts-doc.mjs
import { SCRIPT as S, LINES, LINE_MAX_SECONDS, GUIDE_NAME } from '../src/core/scripts.js';

const cue = (t) => String(t).replace(/\{cue\}/g, '[cue word]').replace(/\{triggers\}/g, '[what was flagged]');
const out = [];
const h = (t) => out.push('', '## ' + t, '');
const table = (head, rows) => { out.push('| ' + head.join(' | ') + ' |', '| ' + head.map(() => '---').join(' | ') + ' |'); for (const r of rows) out.push('| ' + r.map((c) => cue(Array.isArray(c) ? c.join(' / ') : c)).join(' | ') + ' |'); out.push(''); };
const cp = S.calmPlace;
const cl = S.closing;

h('The session, screen by screen');
out.push(`Each row is one speech bubble from ${GUIDE_NAME}. "[cue word]" stands for the user's own cue word.`, '');
table(['Step', 'Screen', 'Bubble text', 'How it moves on'], [
  ['1 Check-in', 'Welcome', [S.welcome.title, ...S.welcome.body], 'Trigger'],
  ['1 Check-in', 'Rating', `${S.start.distress} 0 (${S.scales.distress[0]}) to 10 (${S.scales.distress[1]})`, 'Choose a number, then trigger'],
  ['1 Check-in', 'Rating', `${S.start.calm} 0 (${S.scales.calm[0]}) to 10 (${S.scales.calm[1]})`, 'Choose a number, then trigger'],
  ['2 Breathing', 'Scene fades in', [S.sceneIn.title, S.sceneIn.body], 'By itself'],
  ['2 Breathing', 'Paced breathing', [`${S.breathing.in} / ${S.breathing.out}`, S.breathing.body], 'By itself after 2 minutes'],
  ['3 Calm place', 'Invite', [cp.invite.title, ...cp.invite.body], 'Trigger'],
  ...cp.sense.map((q, i) => ['3 Calm place', `Sense prompt ${i + 1} of 4`, [q, cp.senseBody], 'By itself after 10 seconds']),
  ['3 Calm place', 'Cue word', [cp.cue.title, cp.cue.body], 'Trigger'],
  ['4 Bilateral sets', 'Set 1 to 3', [cp.set.title, ...cp.set.body], 'By itself after 12 passes (24 seconds)'],
  ['4 Bilateral sets', 'Check after each set', [S.check.title, S.check.options.join(' / ')], 'Choose an answer, then trigger'],
  ['4 Bilateral sets', 'Rest between sets', [S.rest.title, S.rest.body], 'By itself; at least 10 seconds between sets'],
  ['4 Bilateral sets', 'Cue-word round (only when sets have ended)', [cp.round.title, cp.round.body], 'By itself after 30 seconds, then the check'],
  ['4 Bilateral sets', 'Mild annoyance', [cp.annoyance.title, ...cp.annoyance.body], 'Trigger'],
  ['4 Bilateral sets', 'Mild annoyance, cue word', [cp.annoyanceRound.title, cp.annoyanceRound.body], 'By itself after 30 seconds, then the check'],
  ['4 Bilateral sets', 'Close of calm place', [cp.end.title, ...cp.end.body], 'Trigger'],
  ['5 Closing', 'Leaving the scene', [S.toRoom.title, S.toRoom.body], 'By itself'],
  ...S.reorient.map((g, i) => ['5 Closing', `Reorient ${i + 1} of ${S.reorient.length}`, g, 'Trigger']),
  ['5 Closing', 'Rating', cl.distress, 'Choose a number, then trigger'],
  ['5 Closing', 'Rating', cl.calm, 'Choose a number, then trigger'],
  ['5 Closing', 'Before and after', [cl.result.title, 'The two start ratings beside the two closing ratings', cl.result.thanks], 'Trigger'],
  ['5 Closing', 'Body check', [cl.body.title, cl.body.body], 'Yes or No'],
  ['5 Closing', 'End', [cl.done.title, `${cl.done.clean} / ${cl.done.flagged} / ${cl.done.test}`, cl.done.off], 'Trigger'],
]);

h('Screens that appear only when something is flagged');
table(['When', 'Bubble text'], [
  ['Closing distress is 7 or more, or 2 points above the start', [cl.contact.title, 'Your therapist: [name, phone, hours]', S.crisis.lifeline, cl.contact.next]],
  ['"Yes" to the body check', [cl.advice.title, ...cl.advice.body]],
  ['A flagged session, while testing', [cl.realOrTest.title, cl.realOrTest.flagged, cl.realOrTest.pause, 'Answers: REAL or TEST']],
]);

h('Grounding');
out.push('Shown when B or Y is pressed, after "Something upsetting came up", after a second "Worse", and once more after a high closing rating. Always in the real-room view.', '');
table(['Step', 'Bubble text'], S.grounding.map((g, i) => [`${i + 1} of ${S.grounding.length}`, g]));

h('Lines to record');
out.push(`${LINES.length} lines. Each one is a separate recording. Where the bubble shows the user's own cue word, the spoken line says "your cue word".`, '');
table(['No.', 'File name', 'Say', 'Keep under'], LINES.map(([id, text], i) => [String(i + 1), id, text, LINE_MAX_SECONDS[id] ? LINE_MAX_SECONDS[id] + ' seconds' : '']));

console.log(out.join('\n').trim());
