// Auto orbit (DJ_PLAN.md D4): sounds revolve around the listener. Pure: no DOM, no audio.
// The spin is applied as small turns each frame (add to the azimuth), so it never fights dragging or a path.

import { wrapAz } from './placement.js';

export const BEATS_PER_BAR = 4;
const LAP_MIN_S = 4;
const LAP_MAX_S = 120;
const REDUCED_MAX_DEG_S = 10;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/**
 * Seconds for one lap. With sync on and a known tempo: `sync` bars per lap (at the playing speed).
 * @param {{lapS:number, sync:string, bpm:number, speed?:number}} o
 */
export function lapSeconds({ lapS, sync, bpm, speed = 1 }) {
  const bars = Number(sync);
  if (sync !== 'off' && bars > 0 && bpm > 0) return clamp((bars * BEATS_PER_BAR * 60) / (bpm * speed), LAP_MIN_S, LAP_MAX_S);
  return clamp(lapS, LAP_MIN_S, LAP_MAX_S);
}

/** Turning speed in degrees per second: + is clockwise seen from above. 0 when off. Capped under reduced motion. */
export function targetDegPerSec({ on, lapSec, dir = 'cw', reduced = false }) {
  if (!on) return 0;
  let v = 360 / lapSec;
  if (reduced) v = Math.min(v, REDUCED_MAX_DEG_S);
  return dir === 'ccw' ? -v : v;
}

/** Eases the current speed towards the target (so the orbit starts and stops smoothly, never with a jump). */
export function easeSpeed(cur, target, dt, tc = 0.6) {
  return cur + (target - cur) * (1 - Math.exp(-dt / tc));
}

/** Height and distance offsets that go with the orbit angle (radians, accumulated). One height cycle per lap, two distance cycles. */
export function waveOffsets(angleRad, { heightWave = false, distBreathe = false } = {}) {
  return {
    el: heightWave ? 15 * Math.sin(angleRad) : 0,
    dist: distBreathe ? 0.5 * Math.sin(2 * angleRad + Math.PI / 2) : 0,
  };
}

/** Which sounds orbit: all, the focused one, or the chosen ones. A sound being held is left alone. */
export function spinnerIds({ who, ids }, sources, focusedId, grabbedId) {
  let list;
  if (who === 'focused') list = sources.filter((s) => s.id === focusedId);
  else if (who === 'chosen') list = sources.filter((s) => ids.includes(s.id));
  else list = sources;
  return list.filter((s) => s.id !== grabbedId).map((s) => s.id);
}

/** `n` azimuths spaced evenly around the full circle, the first at `startAz`. */
export function spreadAz(n, startAz = 0) {
  return Array.from({ length: n }, (_, i) => wrapAz(startAz + (i * 360) / n));
}

/** Where a spinning sound is after turning by `deg`. */
export function turned(az, deg) {
  return wrapAz(az + deg);
}
