import { describe, it, expect } from 'vitest';
import { orbit, flyBy, wander, createPathFollower } from '../src/audio/paths.js';

describe('paths', () => {
  it('orbit goes all the way round and keeps its distance', () => {
    const a = orbit(0, { speed: 90 });
    const b = orbit(2, { speed: 90 });
    expect(a.az).toBeCloseTo(0, 6);
    expect(Math.abs(b.az)).toBeCloseTo(180, 6);
    expect(a.dist).toBe(b.dist);
  });

  it('flyBy stays within its sweep and is nearest mid-pass', () => {
    for (let t = 0; t < 16; t += 0.1) {
      const p = flyBy(t, { centre: { az: 0, el: 0, dist: 2 }, span: 100 });
      expect(Math.abs(p.az)).toBeLessThanOrEqual(50 + 1e-9);
    }
    expect(flyBy(0, {}).dist).toBeLessThan(flyBy(2, {}).dist);
  });

  it('wander stays near its centre and never gets closer than 0.3 m', () => {
    for (let t = 0; t < 120; t += 0.5) {
      const p = wander(t, { centre: { az: 20, el: 0, dist: 2 } });
      expect(Math.abs(p.az - 20)).toBeLessThanOrEqual(50 + 1e-9);
      expect(p.dist).toBeGreaterThanOrEqual(0.3);
    }
  });
});

describe('createPathFollower', () => {
  it('stays put while grabbed', () => {
    const f = createPathFollower({ type: 'orbit', params: { speed: 30 } });
    const p1 = f.position(1);
    f.grab();
    expect(f.position(5)).toEqual(p1);
  });

  for (const type of ['orbit', 'flyBy', 'wander']) {
    it(`${type}: dropping continues from the drop point with no jump`, () => {
      const f = createPathFollower({ type });
      f.position(1);
      f.grab();
      const drop = { az: -70, el: 10, dist: 1.2 };
      f.drop(drop, 10);
      const p = f.position(10);
      expect(p.az).toBeCloseTo(drop.az, 6);
      expect(p.el).toBeCloseTo(drop.el, 6);
      expect(p.dist).toBeCloseTo(drop.dist, 6);
      // and it keeps moving smoothly afterwards
      const q = f.position(10.016);
      expect(Math.abs(q.az - p.az)).toBeLessThan(2);
    });
  }

  it('rejects an unknown path type', () => {
    expect(() => createPathFollower({ type: 'nope' })).toThrow();
  });
});
