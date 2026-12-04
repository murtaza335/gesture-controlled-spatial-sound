// Moving sounds. Each path is pure: (t seconds, params) → { az, el, dist }.
// `centre` ({az, el, dist}) is where the path is anchored; dropping a grabbed sound re-centres it there,
// so a sound never jumps.

import { wrapAz } from '../mapping/placement.js';


/** Circles the listener at a steady speed (degrees per second, + = clockwise seen from above). */
export function orbit(t, { centre = { az: 0, el: 0, dist: 1.5 }, speed = 40, phase = 0 } = {}) {
  return { az: wrapAz(centre.az + phase + speed * t), el: centre.el, dist: centre.dist };
}

/** Sweeps back and forth across `span` degrees, nearer in the middle of the pass. Period in seconds. */
export function flyBy(t, { centre = { az: 0, el: 0, dist: 2 }, span = 140, period = 8, nearBy = 0.8 } = {}) {
  const u = Math.sin((2 * Math.PI * t) / period); // -1..1
  return { az: wrapAz(centre.az + (span / 2) * u), el: centre.el, dist: Math.max(0.3, centre.dist - nearBy * (1 - Math.abs(u))) };
}

/** Drifts slowly in a small area using a few unrelated sine waves (smooth, never repeats quickly). */
export function wander(t, { centre = { az: 0, el: 0, dist: 2 }, azRange = 50, elRange = 12, distRange = 0.6, rate = 0.15 } = {}) {
  return {
    az: wrapAz(centre.az + azRange * (Math.sin(t * rate * 2.1) * 0.6 + Math.sin(t * rate * 3.7 + 1.3) * 0.4)),
    el: centre.el + elRange * Math.sin(t * rate * 2.9 + 0.7),
    dist: Math.max(0.3, centre.dist + distRange * Math.sin(t * rate * 1.7 + 2.1)),
  };
}

export const PATHS = { orbit, flyBy, wander };

/**
 * Keeps one moving sound's state. `grab()` pauses it; `drop(pos)` re-centres the path on where the
 * sound was dropped and restarts it from that exact spot (no jump).
 */
export function createPathFollower({ type, params = {} }) {
  const fn = PATHS[type];
  if (!fn) throw new Error(`unknown path: ${type}`);
  let centre = params.centre ?? { az: 0, el: 0, dist: 1.5 };
  let t0 = 0; // path time at which the current centre was set
  let paused = false;
  let last = null;
  const at = (t) => fn(t - t0, { ...params, centre });
  return {
    get paused() {
      return paused;
    },
    /** Position at time t (seconds). While paused, returns the last position. */
    position(t) {
      if (paused) return last ?? at(t);
      last = at(t);
      return last;
    },
    grab() {
      paused = true;
    },
    /** Shifts the whole route (turn by `az` degrees, raise by `el`, move out by `dist`), e.g. for the auto orbit. */
    nudge({ az = 0, el = 0, dist = 0 } = {}) {
      centre = { az: wrapAz(centre.az + az), el: centre.el + el, dist: centre.dist + dist };
      if (last) last = { az: wrapAz(last.az + az), el: last.el + el, dist: last.dist + dist };
    },
    drop(pos, t) {
      centre = { az: pos.az, el: pos.el, dist: pos.dist };
      t0 = t;
      paused = false;
      // the path at local time 0 may not be exactly at the centre (flyBy, wander), so shift the centre to match
      const start = fn(0, { ...params, centre });
      centre = { az: wrapAz(centre.az - (start.az - pos.az)), el: centre.el - (start.el - pos.el), dist: centre.dist - (start.dist - pos.dist) };
      last = pos;
    },
  };
}
