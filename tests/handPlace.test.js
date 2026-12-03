import { describe, it, expect } from 'vitest';
import { cursorToRoom, landmarkOffsets } from '../src/mapping/handPlace.js';

describe('cursorToRoom', () => {
  it('does nothing when the view is not turned', () => {
    const c = { az: 20, el: 5, dist: 2 };
    expect(cursorToRoom(c, { yaw: 0, pitch: 0 })).toEqual(c);
    expect(cursorToRoom(c, null)).toEqual(c);
  });

  it('adds the view turn, so the hand points at the same place on screen', () => {
    const r = cursorToRoom({ az: 10, el: 0, dist: 2 }, { yaw: 60, pitch: 15 });
    expect(r.az).toBeCloseTo(70, 6);
    expect(r.el).toBeCloseTo(15, 6);
    expect(r.dist).toBe(2);
  });

  it('wraps past 180° the short way round', () => {
    expect(cursorToRoom({ az: 90, el: 0, dist: 1 }, { yaw: 120, pitch: 0 }).az).toBeCloseTo(-150, 6);
  });
});

describe('landmarkOffsets', () => {
  const lm = Array.from({ length: 21 }, (_, i) => ({ x: 0.5 + (i % 5) * 0.01, y: 0.5 - Math.floor(i / 5) * 0.02, z: -i * 0.001 }));

  it('gives 21 points centred on the palm', () => {
    const o = landmarkOffsets(lm, 1);
    expect(o).toHaveLength(21);
    const c = [0, 5, 9, 13, 17].reduce((a, i) => ({ x: a.x + o[i].x / 5, y: a.y + o[i].y / 5, z: a.z + o[i].z / 5 }), { x: 0, y: 0, z: 0 });
    expect(c.x).toBeCloseTo(0, 9);
    expect(c.y).toBeCloseTo(0, 9);
    expect(c.z).toBeCloseTo(0, 9);
  });

  it('points up when the image points up (image y is down)', () => {
    const o = landmarkOffsets(lm, 1);
    expect(o[20].y).toBeGreaterThan(o[0].y);
  });

  it('scales with size', () => {
    const a = landmarkOffsets(lm, 1);
    const b = landmarkOffsets(lm, 2);
    expect(b[8].x).toBeCloseTo(a[8].x * 2, 9);
  });
});
