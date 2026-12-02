import { PARAMS } from '../audio/params.js';

// Pure wording rules for the demo HUD (RECORDING_PLAN.md §3).

/** "CENTRE", "LEFT 60°", "RIGHT 120° behind". Positive azimuth is to the right. */
export function directionText(az) {
  const a = Math.abs(az);
  if (a < 10) return 'CENTRE';
  const side = az < 0 ? 'LEFT' : 'RIGHT';
  return `${side} ${Math.round(a)}°${a > 100 ? ' behind' : ''}`;
}

/** '' (level), 'low', 'slightly up' or 'high'. */
export function heightText(el) {
  if (el < -10) return 'low';
  if (el <= 10) return '';
  if (el <= 25) return 'slightly up';
  return 'high';
}

/** 'close' under 1 m, 'mid' from 1 to 2.5 m, 'far' beyond. */
export function distanceWord(dist) {
  if (dist < 1) return 'close';
  if (dist <= 2.5) return 'mid';
  return 'far';
}

export function distanceText(dist) {
  return `${dist.toFixed(1)} m (${distanceWord(dist)})`;
}

/** Line 2: direction · height (if any) · distance. */
export function positionLine({ az, el, dist }) {
  return [directionText(az), heightText(el), distanceText(dist)].filter(Boolean).join(' · ');
}

/** Line 3: the changed setting with the same name and units as the side panel. `t` is 0..1 for the bar. */
export function settingLine(key, value) {
  const def = PARAMS[key];
  return { label: def.label, text: def.format(value), t: (value - def.min) / (def.max - def.min) };
}

export function spatialBanner(mode) {
  return mode === 'hrtf' ? '3D (HRTF)' : 'Plain stereo';
}
