// Room acoustics. The maths is pure; `buildRoomNodes` (below) is the Web Audio part.

import { sphericalToCartesian } from '../mapping/handToAudio.js';
import { worldToHead } from '../mapping/headPose.js';
import { makeTail } from './impulse.js';

const SPEED_OF_SOUND = 343; // m/s

/** Per-world room descriptions. `size` is width × depth × height in metres, listener in the middle. */
export const ROOMS = {
  dj: { size: { w: 14, d: 22, h: 6 }, absorption: 0.45, tailSeconds: 0.9, tailGain: 0.7, bandDecay: { low: 1.2, mid: 0.9, high: 0.5 } },
  lake: { size: { w: 60, d: 60, h: 40 }, absorption: 0.9, tailSeconds: 2.5, tailGain: 0.25, bandDecay: { low: 2.5, mid: 2.2, high: 1.4 } },
  // Stone Hall: long and bright. Hard stone barely absorbs, so the tail is about 3 s and the treble dies late.
  hall: { size: { w: 18, d: 44, h: 14 }, absorption: 0.12, tailSeconds: 3, tailGain: 0.55, bandDecay: { low: 3.2, mid: 3, high: 2.3 } },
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

/**
 * How much of a sound goes to the room, by its distance: near sounds are dry, far sounds are roomier.
 * 0.4 at 0.5 m rising linearly to 2.5 at 5 m, multiplied into the send level.
 */
export function roomSendScale(dist) {
  const t = Math.min(1, Math.max(0, (dist - 0.5) / 4.5));
  return 0.4 + 2.1 * t; // 0.4 (near) → 2.5 (far), linear
}

const REFLECTION_DIST = 3; // metres: where the six wall echoes sit around the head

/**
 * Builds the live room between `input` (the shared room send) and `output` (the sources bus).
 * - six delayed echoes into six HRTF panners placed round the head: they turn with it (call setPose)
 * - a long tail that does not turn with the head (a convolver pair, crossfaded when the room changes)
 */
export function buildRoomNodes(ctx, { input, output }) {
  const refl = [];
  for (let i = 0; i < 6; i++) {
    const delay = new DelayNode(ctx, { maxDelayTime: 0.5, delayTime: 0.01 });
    const gain = new GainNode(ctx, { gain: 0 });
    const panner = new PannerNode(ctx, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 1 });
    input.connect(delay).connect(gain).connect(panner).connect(output);
    refl.push({ delay, gain, panner, dir: { az: 0, el: 0 } });
  }
  const tails = [0, 1].map(() => {
    const conv = new ConvolverNode(ctx);
    const gain = new GainNode(ctx, { gain: 0 });
    input.connect(conv).connect(gain).connect(output);
    return { conv, gain };
  });
  let active = -1;
  let pose = null;

  function aim() {
    for (const r of refl) {
      const p = worldToHead(sphericalToCartesian(r.dir.az, r.dir.el, REFLECTION_DIST), pose && { ...pose, x: 0, y: 0, z: 0 }); // walls turn with the head, not with leaning
      r.panner.positionX.setTargetAtTime(p.x, ctx.currentTime, 0.015);
      r.panner.positionY.setTargetAtTime(p.y, ctx.currentTime, 0.015);
      r.panner.positionZ.setTargetAtTime(p.z, ctx.currentTime, 0.015);
    }
  }

  return {
    /** Switches to a world's room, fading over about a second. */
    setRoom(name) {
      const room = ROOMS[name];
      if (!room) return;
      const now = ctx.currentTime;
      reflections(room.size, room.absorption).forEach((x, i) => {
        const r = refl[i];
        r.dir = { az: x.az, el: x.el };
        r.delay.delayTime.setTargetAtTime(Math.min(0.45, x.delayMs / 1000), now, 0.25);
        r.gain.gain.setTargetAtTime(x.gain * 0.5, now, 0.25);
      });
      aim();
      const next = active < 0 ? 0 : 1 - active;
      tails[next].conv.buffer = makeTail(ctx, { seconds: room.tailSeconds, bandDecay: room.bandDecay });
      tails[next].gain.gain.setTargetAtTime(room.tailGain, now, 0.25);
      if (active >= 0) tails[active].gain.gain.setTargetAtTime(0, now, 0.25);
      active = next;
    },
    /** Head pose (or null): the wall echoes turn with the head, the tail stays put. */
    setPose(p) {
      pose = p;
      aim();
    },
  };
}
