// @ts-check
/**
 * One source of truth for "where does the picture look" and "where do the ears face" (pure).
 * See IMMERSIVE_PLAN.md §3.
 *
 *   cameraYaw   = LOOK_GAIN × deadzone(headYaw) + manualYaw     what is at the centre of the screen
 *   listenerYaw = cameraYaw + headYaw                           what the ears should hear
 *
 * A sound drawn at the screen centre is therefore always heard from the direction of the screen.
 * `inside` (0..1) is the Outside → Inside blend, so camera and listener ease together.
 * Outside view (`inside` = 0): camera = 0, listener = the head pose, i.e. plain head tracking.
 */
const DEG = Math.PI / 180;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Ignore the first `dz` degrees, then continue from zero (no jump at the edge). */
export function deadzone(v, dz) {
  const m = Math.abs(v) - dz;
  return m <= 0 ? 0 : Math.sign(v) * m;
}

/**
 * @typedef {{yaw:number, pitch:number, roll:number, x:number, y:number, z:number}} Pose
 * @param {{
 *   head?: Pose|null,
 *   manual?: {yaw:number, pitch:number}|null,
 *   inside?: number,
 *   reducedMotion?: boolean,
 *   cfg: {LOOK_GAIN:number, LOOK_GAIN_PITCH:number, DEAD_ZONE_DEG:number, MAX_PITCH:number},
 * }} a
 * @returns {{camera: Pose, listener: Pose, look: {yaw:number, pitch:number}, inside:number}}
 */
export function resolveView({ head = null, manual = null, inside = 0, reducedMotion = false, cfg }) {
  const h = head ?? { yaw: 0, pitch: 0, roll: 0, x: 0, y: 0, z: 0 };
  const m = manual ?? { yaw: 0, pitch: 0 };
  const e = clamp(inside, 0, 1);
  // reduced motion: the head still moves the ears, but the picture only follows the mouse
  const gy = reducedMotion ? 0 : cfg.LOOK_GAIN;
  const gp = reducedMotion ? 0 : cfg.LOOK_GAIN_PITCH;

  const camYaw = e * (gy * deadzone(h.yaw, cfg.DEAD_ZONE_DEG) + m.yaw);
  const camPitch = e * clamp(gp * deadzone(h.pitch, cfg.DEAD_ZONE_DEG) + m.pitch, -cfg.MAX_PITCH, cfg.MAX_PITCH);

  // leaning moves camera and ears by the same amount (none when the picture should stay calm)
  const lean = { x: h.x, y: h.y, z: h.z };
  const camera = { yaw: camYaw, pitch: camPitch, roll: 0, ...(reducedMotion ? { x: 0, y: 0, z: 0 } : lean) };
  const listener = { yaw: camYaw + h.yaw, pitch: camPitch + h.pitch, roll: h.roll, ...lean };
  // outside view: look to listen follows where the head faces; inside: the centre of the screen
  const look = e > 0.5 ? { yaw: camYaw, pitch: camPitch } : { yaw: listener.yaw, pitch: listener.pitch };
  return { camera, listener, look, inside: e };
}

/**
 * Vertical field of view (degrees) that keeps the horizontal one at most `maxHfov`,
 * so wide screens don't stretch balls at the sides into eggs.
 */
export function fovFor(aspect, { FOV, MAX_HFOV }) {
  const cap = (2 * Math.atan(Math.tan((MAX_HFOV * DEG) / 2) / Math.max(aspect, 0.01))) / DEG;
  return Math.min(FOV, cap);
}
