import { describe, it, expect } from 'vitest';
import { scatterPosition, cloneName, nextCloneId, seededRandom, MAX_SOURCES, CLONE_ID_BASE } from '../src/audio/clones.js';
import { rangeFor } from '../src/mapping/placement.js';
import { CONFIG } from '../src/config.js';
import { sphericalToCartesian } from '../src/mapping/handToAudio.js';

const inside = rangeFor({ inside: true }, CONFIG.MAP);
const outside = rangeFor({ inside: false }, CONFIG.MAP);

describe('scatterPosition', () => {
  it('stays inside the allowed range', () => {
    const rng = seededRandom(7);
    for (let i = 0; i < 50; i++) {
      const p = scatterPosition([], outside, rng);
      expect(p.az).toBeGreaterThanOrEqual(outside.azMin);
      expect(p.az).toBeLessThanOrEqual(outside.azMax);
      expect(p.el).toBeGreaterThanOrEqual(outside.elMin);
      expect(p.el).toBeLessThanOrEqual(outside.elMax);
      expect(p.dist).toBeGreaterThanOrEqual(outside.distMin);
      expect(p.dist).toBeLessThanOrEqual(outside.distMax);
    }
  });

  it('keeps clear of the sounds that are already there', () => {
    const existing = [{ az: 0, el: 0, dist: 1.5 }, { az: 90, el: 0, dist: 1.5 }, { az: -90, el: 0, dist: 1.5 }];
    const p = scatterPosition(existing, inside, seededRandom(3));
    const a = sphericalToCartesian(p.az, p.el, p.dist);
    for (const s of existing) {
      const b = sphericalToCartesian(s.az, s.el, s.dist);
      expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeGreaterThan(1);
    }
  });

  it('spreads many clones out instead of stacking them', () => {
    const rng = seededRandom(11);
    const placed = [{ az: 0, el: 0, dist: 1.5 }];
    for (let i = 0; i < 5; i++) placed.push(scatterPosition(placed, inside, rng));
    const pts = placed.map((s) => sphericalToCartesian(s.az, s.el, s.dist));
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        expect(Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y, pts[i].z - pts[j].z)).toBeGreaterThan(0.5);
      }
    }
  });
});

describe('cloneName and ids', () => {
  it('numbers copies from 2 and never repeats a name', () => {
    const list = [{ name: 'Drums' }];
    expect(cloneName('Drums', list)).toBe('Drums 2');
    list.push({ name: 'Drums 2' });
    expect(cloneName('Drums', list)).toBe('Drums 3');
    expect(cloneName('Drums 2', list)).toBe('Drums 3'); // cloning a copy keeps the same base name
  });

  it('clone ids start at the base and keep counting up', () => {
    expect(nextCloneId([{ id: 0 }, { id: 3 }])).toBe(CLONE_ID_BASE);
    expect(nextCloneId([{ id: 0 }, { id: CLONE_ID_BASE }])).toBe(CLONE_ID_BASE + 1);
  });

  it('has a sensible cap', () => {
    expect(MAX_SOURCES).toBeGreaterThan(4);
    expect(MAX_SOURCES).toBeLessThanOrEqual(16);
  });
});
