// Where a sound may be placed. Pure: no DOM, no audio.
// Outside (and during study runs) the range is the map's ±90°. Inside the room it is the full circle.

/** Wraps an azimuth in degrees to (-180, 180]. */
export function wrapAz(az) {
  const w = ((((az + 180) % 360) + 360) % 360) - 180;
  return w === -180 ? 180 : w;
}

/** Shortest signed turn from `from` to `to`, in degrees (never the long way round). */
export function shortestAzDelta(from, to) {
  return wrapAz(to - from);
}

/**
 * Limits for az/el/dist. `map` is CONFIG.MAP.
 * Study runs always use the map's range, so results stay comparable.
 */
export function rangeFor({ inside = false, study = false }, map) {
  const full = inside && !study;
  return {
    azMin: full ? -180 : map.azMin,
    azMax: full ? 180 : map.azMax,
    elMin: map.elMin,
    elMax: map.elMax,
    distMin: map.distMin,
    distMax: map.distMax,
    wraps: full,
  };
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Clamps a position patch ({az?, el?, dist?}) to a range. Azimuth wraps when the range is the full circle. */
export function clampPosition(p, range) {
  const out = {};
  if (p.az !== undefined) out.az = range.wraps ? wrapAz(p.az) : clamp(p.az, range.azMin, range.azMax);
  if (p.el !== undefined) out.el = clamp(p.el, range.elMin, range.elMax);
  if (p.dist !== undefined) out.dist = clamp(p.dist, range.distMin, range.distMax);
  return out;
}
