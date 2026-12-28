// Tells a nod from a head shake, from the head's pitch and yaw over time. Pure: fed with samples.
//
// A nod is at least three changes of direction in pitch, each swing 5 degrees or more, inside
// 1.6 seconds, while the head turns much less than it tips. A shake is the same for yaw, with
// swings of 7 degrees or more. A slow look around or a single glance down is neither.

const WINDOW_MS = 1600;

function makeAxis(minSwing) {
  return { ext: null, dir: 0, turns: [], minSwing };
}

function feedAxis(a, t, v) {
  if (a.ext === null) { a.ext = v; return; }
  const d = v - a.ext;
  if (a.dir === 0) {
    if (Math.abs(d) >= a.minSwing) { a.dir = Math.sign(d); a.ext = v; a.turns.push({ t, swing: Math.abs(d) }); }
    return;
  }
  if (Math.sign(d) === a.dir || d === 0) { a.ext = v; return; }   // still going the same way: follow it
  if (Math.abs(d) >= a.minSwing) {                                 // came back far enough: a turn
    a.dir = -a.dir;
    a.turns.push({ t, swing: Math.abs(d) });
    a.ext = v;
  }
}

function recent(a, t) {
  while (a.turns.length && t - a.turns[0].t > WINDOW_MS) a.turns.shift();
  return a.turns;
}

export function createGestureDetector() {
  let pitch = makeAxis(5);
  let yaw = makeAxis(7);
  let lastYaw = null;
  let yawAcc = 0;
  let quietUntil = 0;
  let lastT = null;
  const reset = () => { pitch = makeAxis(5); yaw = makeAxis(7); };
  return {
    reset,
    /** t in ms, angles in degrees. Returns 'nod', 'shake' or null. */
    feed(t, pitchDeg, yawDeg) {
      if (lastT !== null && t - lastT > 400) reset();   // tracking dropped out
      lastT = t;
      if (lastYaw !== null) {
        let d = yawDeg - lastYaw;
        if (d > 180) d -= 360; else if (d < -180) d += 360;
        yawAcc += d;
      }
      lastYaw = yawDeg;
      feedAxis(pitch, t, pitchDeg);
      feedAxis(yaw, t, yawAcc);
      if (t < quietUntil) return null;
      const p = recent(pitch, t);
      const y = recent(yaw, t);
      const sum = (arr) => arr.reduce((s, x) => s + x.swing, 0);
      let out = null;
      if (p.length >= 3 && sum(p) > 2.2 * sum(y)) out = 'nod';
      else if (y.length >= 3 && sum(y) > 2.2 * sum(p)) out = 'shake';
      if (out) { quietUntil = t + 1500; reset(); }
      return out;
    },
  };
}
