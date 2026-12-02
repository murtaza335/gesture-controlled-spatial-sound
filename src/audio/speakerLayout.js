// The club's six speakers. One shared list, used by both the picture and the sound.
// Azimuth in degrees: 0 = straight ahead, positive = right. Listed in order round the circle.

export const SPEAKER_LAYOUT = [
  { name: 'rear left', az: -133 },
  { name: 'side left', az: -72 },
  { name: 'front left', az: -23 },
  { name: 'front right', az: 23 },
  { name: 'side right', az: 72 },
  { name: 'rear right', az: 133 },
];

const wrap = (a) => ((((a + 180) % 360) + 360) % 360) - 180;

/**
 * Gain for each speaker for a sound at `az`. Constant power between the two nearest speakers
 * (cos/sin crossfade), all the way round, so the sum of squares is always 1 and there is no gap at ±180°.
 * Returns an array the same length as the layout.
 */
export function speakerGains(az, layout = SPEAKER_LAYOUT) {
  const n = layout.length;
  const gains = new Array(n).fill(0);
  const a = wrap(az);
  // find the speaker i whose az is the last one at or before `a`, going round the circle
  let best = -1;
  let bestFrac = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const span = (wrap(layout[j].az - layout[i].az) + 360) % 360 || 360;
    const off = (wrap(a - layout[i].az) + 360) % 360;
    if (off <= span) {
      best = i;
      bestFrac = off / span;
      break;
    }
  }
  const i = best;
  const j = (i + 1) % n;
  const theta = bestFrac * (Math.PI / 2);
  gains[i] = Math.cos(theta);
  gains[j] = Math.sin(theta);
  return gains;
}
