// Room acoustics. The maths is pure; `buildRoomNodes` (below) is the Web Audio part.

const SPEED_OF_SOUND = 343; // m/s

/** Per-world room descriptions. `size` is width × depth × height in metres, listener in the middle. */
export const ROOMS = {
  dj: { size: { w: 14, d: 22, h: 6 }, absorption: 0.45, tailSeconds: 0.9, tailGain: 0.7, bandDecay: { low: 1.2, mid: 0.9, high: 0.5 } },
  lake: { size: { w: 60, d: 60, h: 40 }, absorption: 0.9, tailSeconds: 2.5, tailGain: 0.25, bandDecay: { low: 2.5, mid: 2.2, high: 1.4 } },
};

/**
 * The six first reflections (left, right, front, back, floor, ceiling) of a box room, listener at its centre.
 * Image-source model: the echo travels to the wall and back, so path = 2 × distance to that wall.
 * az/el are degrees (0 = ahead, + = right, + = up). delayMs counts from the direct sound.
 * gain is 0..1: wall absorption and distance both make it quieter.
 */
export function reflections(size, absorption = 0.4) {
  const walls = [
    { name: 'left', az: -90, el: 0, dist: size.w / 2 },
    { name: 'right', az: 90, el: 0, dist: size.w / 2 },
    { name: 'front', az: 0, el: 0, dist: size.d / 2 },
    { name: 'back', az: 180, el: 0, dist: size.d / 2 },
    { name: 'floor', az: 0, el: -90, dist: 1.6 }, // ears are about 1.6 m above the floor
    { name: 'ceiling', az: 0, el: 90, dist: Math.max(0.5, size.h - 1.6) },
  ];
  const a = Math.min(1, Math.max(0, absorption));
  return walls.map((w) => {
    const path = 2 * w.dist;
    return {
      name: w.name,
      az: w.az,
      el: w.el,
      delayMs: (path / SPEED_OF_SOUND) * 1000,
      gain: Math.min(1, (1 - a) * Math.min(1, 3 / path)),
    };
  });
}

/**
 * Tail decay curve for one frequency band: amplitude at time t (seconds) for a tail of `seconds`.
 * Treble dies first because each band has its own (shorter) decay time.
 */
export function bandEnvelope(t, bandSeconds) {
  if (t < 0 || t >= bandSeconds) return 0;
  return Math.pow(10, (-60 * t) / bandSeconds / 20); // −60 dB at the end of the band's decay time
}
