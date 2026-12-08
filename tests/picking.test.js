import { describe, it, expect } from 'vitest';
import { screenToRay, pickSound, pointOnSphere, angleToSound } from '../src/mapping/picking.js';

const cam = (o = {}) => ({ yaw: 0, pitch: 0, x: 0, y: 0, z: 0, ...o });
const view = { fov: 60, aspect: 16 / 9 };
const centre = (camera) => screenToRay({ ndcX: 0, ndcY: 0, camera, ...view });

describe('screenToRay', () => {
  it('the screen centre looks along the camera direction', () => {
    const r = centre(cam());
    expect(r.dir.x).toBeCloseTo(0, 9);
    expect(r.dir.z).toBeCloseTo(-1, 9);
    const t = centre(cam({ yaw: 90 }));
    expect(t.dir.x).toBeCloseTo(1, 9);
  });
  it('the right edge points right, the top edge points up', () => {
    expect(screenToRay({ ndcX: 1, ndcY: 0, camera: cam(), ...view }).dir.x).toBeGreaterThan(0);
    expect(screenToRay({ ndcX: 0, ndcY: 1, camera: cam(), ...view }).dir.y).toBeGreaterThan(0);
  });
  it('the top edge is half the field of view above the centre', () => {
    const r = screenToRay({ ndcX: 0, ndcY: 1, camera: cam(), ...view });
    expect(Math.asin(r.dir.y) * (180 / Math.PI)).toBeCloseTo(30, 6);
  });
});

describe('pickSound', () => {
  const sources = [
    { id: 0, az: 0, el: 0, dist: 2 },
    { id: 1, az: 40, el: 0, dist: 2 },
    { id: 2, az: 180, el: 0, dist: 2 }, // directly behind
  ];
  it('picks the sound under the cursor', () => {
    expect(pickSound(centre(cam()), sources).id).toBe(0);
  });
  it('picks nothing when no sound is near the ray', () => {
    expect(pickSound(centre(cam({ yaw: -90 })), sources)).toBeNull();
  });
  it('after turning round, the sound behind is the one in front of the camera', () => {
    expect(pickSound(centre(cam({ yaw: 180 })), sources).id).toBe(2);
    expect(pickSound(centre(cam({ yaw: -180 })), sources).id).toBe(2);
  });
  it('works from an off-centre camera', () => {
    // standing 1 m to the right, the sound at az 0, dist 2 is up-left of straight ahead
    const ray = centre(cam({ x: 1 }));
    expect(angleToSound(ray, sources[0])).toBeGreaterThan(20);
    const aimed = screenToRay({ ndcX: -0.5, ndcY: 0, camera: cam({ x: 1 }), ...view });
    expect(angleToSound(aimed, sources[0])).toBeLessThan(angleToSound(ray, sources[0]));
  });
});

describe('pointOnSphere', () => {
  it('straight ahead lands at azimuth 0 at the given distance', () => {
    const p = pointOnSphere(centre(cam()), 2.5);
    expect(p.az).toBeCloseTo(0, 6);
    expect(p.el).toBeCloseTo(0, 6);
    expect(p.dist).toBe(2.5);
  });
  it('round trip: aiming at a sound and projecting gives its direction back', () => {
    const s = { az: -65, el: 20, dist: 2 };
    // aim the camera straight at the sound
    const ray = centre(cam({ yaw: s.az, pitch: s.el }));
    const p = pointOnSphere(ray, s.dist);
    expect(p.az).toBeCloseTo(s.az, 5);
    expect(p.el).toBeCloseTo(s.el, 5);
  });
  it('can place a sound behind the listener', () => {
    const p = pointOnSphere(centre(cam({ yaw: 170 })), 2);
    expect(Math.abs(p.az)).toBeGreaterThan(165);
  });
  it('stays on the sphere from an off-centre camera', () => {
    const p = pointOnSphere(centre(cam({ x: 0.5 })), 2);
    expect(p.dist).toBe(2);
    expect(p.az).toBeCloseTo((Math.asin(0.5 / 2) * 180) / Math.PI, 6); // a camera 0.5 m to the right sees the sphere 14.5° to the right
  });
});

describe('pointOnSphere from outside the sphere (outside 3D view)', () => {
  // a camera above and behind the listener, looking down towards the origin, as the outside view does
  const origin = { x: 0, y: 2.5, z: 5.5 };
  const toward = (p) => {
    const v = { x: p.x - origin.x, y: p.y - origin.y, z: p.z - origin.z };
    const l = Math.hypot(v.x, v.y, v.z);
    return { origin, dir: { x: v.x / l, y: v.y / l, z: v.z / l } };
  };
  it('without a hint it keeps the far crossing (the inside-view rule)', () => {
    expect(pointOnSphere(toward({ x: 0, y: 0, z: -2 }), 2).az).toBeCloseTo(0, 5); // far root: in front
  });
  it('keeps a sound in front on the front side', () => {
    const p = pointOnSphere(toward({ x: 0.3, y: 0, z: -2 }), 2, { az: 0, el: 0 });
    expect(Math.abs(p.az)).toBeLessThan(90);
    expect(p.az).toBeGreaterThan(0);
  });
  it('keeps a sound behind on the back side (the near crossing)', () => {
    const p = pointOnSphere(toward({ x: 0.3, y: 0, z: 2 }), 2, { az: 180, el: 0 });
    expect(Math.abs(p.az)).toBeGreaterThan(90);
  });
  it('slides along the rim when the pointer is off the sphere', () => {
    const p = pointOnSphere(toward({ x: 6, y: 0, z: 0 }), 2, { az: 80, el: 0 });
    expect(p).not.toBeNull();
    expect(p.dist).toBe(2);
    expect(p.az).toBeGreaterThan(45);
  });
});
