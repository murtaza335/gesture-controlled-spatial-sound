import { describe, it, expect } from 'vitest';
import { matrixToPose, subtractNeutral, worldToHead, stereoPan, makeNeutral, headBasis, nearGain } from '../src/mapping/headPose.js';
import { sphericalToCartesian } from '../src/mapping/handToAudio.js';

const DEG = Math.PI / 180;
const near = (a, b, eps = 1e-6) => expect(Math.abs(a - b)).toBeLessThan(eps);

/** Column-major matrix from three camera-space columns plus translation. */
function matrix(cols, t = [0, 0, 0]) {
  return [...cols[0], 0, ...cols[1], 0, ...cols[2], 0, ...t, 1];
}
const I = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

describe('matrixToPose', () => {
  it('identity is neutral', () => {
    const p = matrixToPose(matrix(I));
    near(p.yaw, 0); near(p.pitch, 0); near(p.roll, 0);
  });

  it('turning to the user right gives positive yaw', () => {
    // user's right = camera −X, so the face forward vector (col 2) leans to −X in camera space
    const a = 30 * DEG;
    const m = matrix([[Math.cos(a), 0, Math.sin(a)], [0, 1, 0], [-Math.sin(a), 0, Math.cos(a)]]);
    const p = matrixToPose(m);
    near(p.yaw, 30); near(p.pitch, 0); near(p.roll, 0);
  });

  it('looking up gives positive pitch', () => {
    const a = 20 * DEG;
    const m = matrix([[1, 0, 0], [0, Math.cos(a), -Math.sin(a)], [0, Math.sin(a), Math.cos(a)]]);
    const p = matrixToPose(m);
    near(p.pitch, 20); near(p.yaw, 0); near(p.roll, 0);
  });

  it('tilting to the right shoulder gives positive roll', () => {
    // head up vector (col 1) leans towards the user's right = camera −X
    const a = 15 * DEG;
    const m = matrix([[Math.cos(a), Math.sin(a), 0], [-Math.sin(a), Math.cos(a), 0], [0, 0, 1]]);
    const p = matrixToPose(m);
    near(p.roll, 15); near(p.yaw, 0); near(p.pitch, 0);
  });

  it('ignores uniform scale in the matrix', () => {
    const a = 25 * DEG;
    const base = [[Math.cos(a), 0, Math.sin(a)], [0, 1, 0], [-Math.sin(a), 0, Math.cos(a)]];
    const scaled = base.map((c) => c.map((v) => v * 1.7));
    near(matrixToPose(matrix(scaled)).yaw, matrixToPose(matrix(base)).yaw);
  });

  it('leaning towards the screen gives negative z; moving right gives positive x', () => {
    // user in front of the camera: camera-space z negative. Leaning in makes it less negative.
    const far = matrixToPose(matrix(I, [0, 0, -60]));
    const near_ = matrixToPose(matrix(I, [0, 0, -50]));
    expect(near_.z - far.z).toBeLessThan(0);
    // user moving to their right = camera −X
    expect(matrixToPose(matrix(I, [-10, 0, -60])).x).toBeGreaterThan(0);
    near(matrixToPose(matrix(I, [0, 10, -60])).y, 0.1);
  });
});

describe('subtractNeutral', () => {
  it('subtracts every axis', () => {
    const p = subtractNeutral({ yaw: 10, pitch: 5, roll: 2, x: 0.1, y: 0, z: -0.2 }, { yaw: 4, pitch: 5, roll: 0, x: 0.1, y: 0, z: 0 });
    expect(p).toEqual({ yaw: 6, pitch: 0, roll: 2, x: 0, y: 0, z: -0.2 });
  });
});

describe('worldToHead', () => {
  it('is the identity when there is no pose', () => {
    expect(worldToHead({ x: 1, y: 2, z: -3 }, null)).toEqual({ x: 1, y: 2, z: -3 });
  });

  it('is the identity for a neutral pose', () => {
    const r = sphericalToCartesian(40, 20, 1.7);
    const h = worldToHead(r, makeNeutral());
    near(h.x, r.x); near(h.y, r.y); near(h.z, r.z);
  });

  it('turning left moves a front sound to the right ear', () => {
    const h = worldToHead({ x: 0, y: 0, z: -1 }, { ...makeNeutral(), yaw: -30 });
    near(h.x, 0.5);
    near(h.z, -Math.cos(30 * DEG));
  });

  it('turning to face a sound centres it', () => {
    const room = sphericalToCartesian(40, 0, 1.5);
    const h = worldToHead(room, { ...makeNeutral(), yaw: 40 });
    near(h.x, 0); near(h.z, -1.5);
  });

  it('looking up moves a front sound below the horizon', () => {
    const h = worldToHead({ x: 0, y: 0, z: -1 }, { ...makeNeutral(), pitch: 30 });
    expect(h.y).toBeLessThan(0);
  });

  it('rotation preserves distance', () => {
    const r = sphericalToCartesian(-55, 25, 2.2);
    const h = worldToHead(r, { yaw: 33, pitch: -12, roll: 9, x: 0, y: 0, z: 0 });
    near(Math.hypot(h.x, h.y, h.z), 2.2, 1e-9);
  });

  it('leaning towards a front source reduces its distance', () => {
    const r = { x: 0, y: 0, z: -1.5 };
    const h = worldToHead(r, { ...makeNeutral(), z: -0.3 });
    near(Math.hypot(h.x, h.y, h.z), 1.2);
  });

  it('basis vectors are orthonormal', () => {
    const { forward, right, up } = headBasis({ yaw: 20, pitch: 10, roll: 7, x: 0, y: 0, z: 0 });
    const d = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    near(d(forward, right), 0); near(d(forward, up), 0); near(d(right, up), 0);
    near(d(forward, forward), 1);
  });
});

describe('stereoPan', () => {
  it('matches sin(az) for a neutral pose', () => {
    const r = sphericalToCartesian(50, 20, 1.3);
    near(stereoPan(r), Math.sin(50 * DEG));
  });
  it('is 0 when the source is straight above', () => {
    expect(stereoPan({ x: 0, y: 1, z: 0 })).toBe(0);
  });
});

describe('nearGain', () => {
  const o = { min: 0.3, max: 1.5, minDist: 0.25 };
  it('is 1 when nothing moved', () => {
    expect(nearGain(1.5, 1.5, o)).toBe(1);
    expect(nearGain(0.5, 0.5, o)).toBe(1);
  });
  it('is 1 for any distance beyond 1 m (the panner handles that)', () => {
    expect(nearGain(3, 1.2, o)).toBe(1);
  });
  it('boosts when leaning in below 1 m, up to the cap', () => {
    near(nearGain(0.8, 1.5, o), 1.25);
    expect(nearGain(0.3, 1.5, o)).toBe(1.5);
  });
  it('reduces when leaning away from a sound that was already close, down to the floor', () => {
    near(nearGain(0.9, 0.5, o), 0.5 / 0.9);
    expect(nearGain(5, 0.25, o)).toBe(0.3);
  });
});
