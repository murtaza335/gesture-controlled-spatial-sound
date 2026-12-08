// Picking sounds in the 3D room with the mouse. Pure maths, no DOM.
// Room coordinates (metres): x right, y up, z backwards (the listener looks along -z), as in sphericalToCartesian.

import { sphericalToCartesian } from './handToAudio.js';

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;

const norm = (v) => {
  const l = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / l, y: v.y / l, z: v.z / l };
};
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });

/**
 * A screen point → a ray from the camera.
 * @param {{ndcX:number, ndcY:number, camera:{yaw:number,pitch:number,x?:number,y?:number,z?:number}, fov:number, aspect:number}} a
 *   ndcX/ndcY run from -1 (left / bottom) to +1 (right / top). fov is the vertical field of view in degrees.
 * @returns {{origin:{x:number,y:number,z:number}, dir:{x:number,y:number,z:number}}}
 */
export function screenToRay({ ndcX, ndcY, camera, fov, aspect }) {
  const yaw = camera.yaw * RAD;
  const pitch = camera.pitch * RAD;
  const forward = { x: Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) };
  const right = norm(cross(forward, { x: 0, y: 1, z: 0 }));
  const up = cross(right, forward);
  const ty = Math.tan((fov * RAD) / 2);
  const tx = ty * aspect;
  return {
    origin: { x: camera.x ?? 0, y: camera.y ?? 0, z: camera.z ?? 0 },
    dir: norm({
      x: forward.x + ndcX * tx * right.x + ndcY * ty * up.x,
      y: forward.y + ndcX * tx * right.y + ndcY * ty * up.y,
      z: forward.z + ndcX * tx * right.z + ndcY * ty * up.z,
    }),
  };
}

/** Angle in degrees between the ray and the direction from its origin to a sound. */
export function angleToSound(ray, s) {
  const p = sphericalToCartesian(s.az, s.el, s.dist);
  const v = norm({ x: p.x - ray.origin.x, y: p.y - ray.origin.y, z: p.z - ray.origin.z });
  return Math.acos(Math.min(1, Math.max(-1, dot(v, ray.dir)))) * DEG;
}

/** The sound nearest the ray by angle, within `maxDeg`; null if none. */
export function pickSound(ray, sources, maxDeg = 12) {
  let best = null;
  for (const s of sources) {
    const a = angleToSound(ray, s);
    if (a <= maxDeg && (!best || a < best.angle)) best = { id: s.id, angle: a };
  }
  return best;
}

/**
 * Where the ray meets a sphere of radius `dist` round the listener (the room origin): { az, el, dist }, or null.
 * Without `near`: the far root (the camera is inside the sphere, as in the inside view).
 * With `near` ({az, el}, e.g. where the held sound is now; the camera may be outside the sphere): of the two
 * crossings, the one nearer `near`, so a sound never jumps to the other side; and when the ray misses the sphere,
 * the point of the sphere nearest the ray (the sound slides along the rim instead of stopping).
 */
export function pointOnSphere(ray, dist, near = null) {
  const o = ray.origin;
  const d = ray.dir;
  const b = dot(o, d);
  const c = dot(o, o) - dist * dist;
  const disc = b * b - c;
  const at = (t) => ({ x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t });
  const toSph = (p) => {
    const l = Math.hypot(p.x, p.y, p.z) || 1;
    return { az: Math.atan2(p.x, -p.z) * DEG, el: Math.asin(Math.min(1, Math.max(-1, p.y / l))) * DEG, dist };
  };
  if (!near) {
    if (disc < 0) return null;
    const t = -b + Math.sqrt(disc); // the far root: the camera is inside the sphere
    if (t < 0) return null;
    return toSph(at(t));
  }
  if (disc < 0) return toSph(at(Math.max(0, -b))); // the ray's closest approach, pushed out onto the sphere
  const q = Math.sqrt(disc);
  const roots = [-b - q, -b + q].filter((t) => t >= 0);
  if (!roots.length) return null;
  const n = sphericalToCartesian(near.az, near.el, dist);
  const gap = (t) => {
    const p = at(t);
    return (p.x - n.x) ** 2 + (p.y - n.y) ** 2 + (p.z - n.z) ** 2;
  };
  return toSph(at(roots.reduce((a, t) => (gap(t) < gap(a) ? t : a))));
}
