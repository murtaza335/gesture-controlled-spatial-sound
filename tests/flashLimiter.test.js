import { describe, it, expect } from 'vitest';
import { createFlashLimiter } from '../src/visuals/flashLimiter.js';

describe('flashLimiter', () => {
  it('never allows more than 3 flashes in any one second', () => {
    const f = createFlashLimiter();
    const accepted = [];
    for (let t = 0; t < 10; t += 0.05) if (f.accept(t)) accepted.push(t);
    for (const a of accepted) expect(accepted.filter((b) => b >= a && b < a + 1).length).toBeLessThanOrEqual(3);
    expect(accepted.length).toBeGreaterThanOrEqual(25); // it still lets some through
  });

  it('allows flashes again after the window passes', () => {
    const f = createFlashLimiter();
    expect([0, 0.1, 0.2].map((t) => f.accept(t))).toEqual([true, true, true]);
    expect(f.accept(0.3)).toBe(false);
    expect(f.accept(1.01)).toBe(true);
  });

  it('reduced motion allows no sharp flashes', () => {
    const f = createFlashLimiter({ reduced: true });
    expect([0, 1, 2, 3].some((t) => f.accept(t))).toBe(false);
  });
});
