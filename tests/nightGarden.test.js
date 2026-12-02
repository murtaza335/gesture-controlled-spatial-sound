import { describe, it, expect } from 'vitest';
import { createPathFollower } from '../src/audio/paths.js';

// The Night Garden's moving stems use these exact path settings (demoTracks.js).
describe('Night Garden moving stems', () => {
  it('the bee circles the listener and keeps its distance', () => {
    const f = createPathFollower({ type: 'orbit', params: { speed: 55, centre: { az: 0, el: 5, dist: 1.2 } } });
    const a = f.position(0);
    const b = f.position(3);
    expect(a.dist).toBe(1.2);
    expect(b.dist).toBe(1.2);
    expect(b.az).not.toBe(a.az);
  });
  it('the leaves stay within a wide area around their start', () => {
    const f = createPathFollower({ type: 'wander', params: { centre: { az: 30, el: 5, dist: 2.5 } } });
    for (let t = 0; t < 60; t += 1) {
      const p = f.position(t);
      expect(Math.abs(p.az - 30)).toBeLessThanOrEqual(50 + 1e-9);
    }
  });
});
