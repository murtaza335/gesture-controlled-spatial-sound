// @ts-check
/**
 * Head pose maths (pure). App space: listener at the origin facing −Z, +X right, +Y up.
 *   yaw   > 0 : user turns to their right      (degrees)
 *   pitch > 0 : user looks up                   (degrees)
 *   roll  > 0 : user tilts to their right shoulder (degrees)
 *   x, y, z   : head movement from neutral, metres; leaning towards the screen is −z
 *
 * @typedef {{yaw:number, pitch:number, roll:number, x:number, y:number, z:number}} HeadPose
 */
const DEG = Math.PI / 180;

/** @returns {HeadPose} */
export const makeNeutral = () => ({ yaw: 0, pitch: 0, roll: 0, x: 0, y: 0, z: 0 });
export const NEUTRAL = Object.freeze(makeNeutral());

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/**
 * MediaPipe facial transformation matrix (column-major 4×4, unmirrored camera space, +X image right,
 * face looks along +Z, translation in centimetres) → pose in app space.
 * Camera space → app space is a half turn about Y: (x, y, z) → (−x, y, −z).
 * If a sign is wrong on real hardware, fix it here only.
 * @param {ArrayLike<number>} m
 * @returns {HeadPose}
 */
export function matrixToPose(m) {
  const forward = norm([-m[8], m[9], -m[10]]);
  const up = norm([-m[4], m[5], -m[6]]);
  const yaw = Math.atan2(forward[0], -forward[2]);
  const pitch = Math.asin(clamp(forward[1], -1, 1));
  const r0 = [Math.cos(yaw), 0, Math.sin(yaw)];
  const roll = Math.atan2(dot(up, r0), dot(up, cross(r0, forward)));
  return {
    yaw: yaw / DEG,
    pitch: pitch / DEG,
    roll: roll / DEG,
    x: -m[12] / 100,
    y: m[13] / 100,
    z: -m[14] / 100,
  };
}

/** Pose relative to a stored neutral pose (angles and positions subtract). */
export function subtractNeutral(p, n) {
  return { yaw: p.yaw - n.yaw, pitch: p.pitch - n.pitch, roll: p.roll - n.roll, x: p.x - n.x, y: p.y - n.y, z: p.z - n.z };
}

/** Per-axis blend of two poses. t = 0 → a, t = 1 → b. */
export function lerpPose(a, b, t) {
  const o = makeNeutral();
  for (const k of /** @type {const} */ (['yaw', 'pitch', 'roll', 'x', 'y', 'z'])) o[k] = a[k] + (b[k] - a[k]) * t;
  return o;
}

/** Head basis vectors (in room space) for a pose. */
export function headBasis(pose) {
  const y = pose.yaw * DEG;
  const p = pose.pitch * DEG;
  const r = pose.roll * DEG;
  const forward = [Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p)];
  const r0 = [Math.cos(y), 0, Math.sin(y)];
  const up0 = cross(r0, forward);
  const cr = Math.cos(r);
  const sr = Math.sin(r);
  const up = [up0[0] * cr + r0[0] * sr, up0[1] * cr + r0[1] * sr, up0[2] * cr + r0[2] * sr];
  const right = [r0[0] * cr - up0[0] * sr, r0[1] * cr - up0[1] * sr, r0[2] * cr - up0[2] * sr];
  return { forward, right, up };
}

/**
 * Room position → position relative to the head, in listener coordinates (facing −Z).
 * @param {{x:number,y:number,z:number}} room @param {HeadPose|null} pose
 */
export function worldToHead(room, pose) {
  if (!pose) return { x: room.x, y: room.y, z: room.z };
  const { forward, right, up } = headBasis(pose);
  const v = [room.x - pose.x, room.y - pose.y, room.z - pose.z];
  return { x: dot(v, right), y: dot(v, up), z: -dot(v, forward) };
}

/** Plain-stereo pan (−1…1) for a head-relative position. Equals sin(az) for a neutral pose. */
export function stereoPan(p) {
  const h = Math.hypot(p.x, p.z);
  return h < 1e-6 ? 0 : p.x / h;
}

/**
 * Extra loudness for sounds closer than 1 m. The HRTF panner stops getting louder below 1 m, so when the head
 * leans in we add 1/d ourselves. It is relative to the room distance, so a sound that was already close
 * doesn't jump when head tracking turns on. Returns 1 when nothing moved.
 */
export function nearGain(dHead, dRoom, { min, max, minDist }) {
  const f = (d) => Math.max(1, 1 / Math.max(d, minDist));
  return Math.min(max, Math.max(min, f(dHead) / f(dRoom)));
}

/** True when the pose is (nearly) neutral, so callers can skip the maths. */
export function isNeutral(p, eps = 1e-4) {
  return !p || (Math.abs(p.yaw) < eps && Math.abs(p.pitch) < eps && Math.abs(p.roll) < eps && Math.abs(p.x) < eps && Math.abs(p.y) < eps && Math.abs(p.z) < eps);
}
