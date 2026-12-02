import { describe, it, expect } from 'vitest';
import { stepDone, STEPS } from '../src/ui/headIntro.js';

const pose = (o = {}) => ({ yaw: 0, z: 0, ...o });

describe('intro steps', () => {
  it('has the six steps in order', () => {
    expect(STEPS.map((s) => s.id)).toEqual(['phones', 'centre', 'left', 'right', 'lean', 'final']);
  });
  it('centring needs a tracked face held for a moment', () => {
    expect(stepDone('centre', { pose: pose(), status: 'tracking', elapsedMs: 500 })).toBe(false);
    expect(stepDone('centre', { pose: pose(), status: 'holding', elapsedMs: 5000 })).toBe(false);
    expect(stepDone('centre', { pose: pose(), status: 'tracking', elapsedMs: 1600 })).toBe(true);
  });
  it('left needs a real turn to the left, right a real turn to the right', () => {
    expect(stepDone('left', { pose: pose({ yaw: -10 }), status: 'tracking', elapsedMs: 0 })).toBe(false);
    expect(stepDone('left', { pose: pose({ yaw: -21 }), status: 'tracking', elapsedMs: 0 })).toBe(true);
    expect(stepDone('left', { pose: pose({ yaw: 30 }), status: 'tracking', elapsedMs: 0 })).toBe(false);
    expect(stepDone('right', { pose: pose({ yaw: 21 }), status: 'tracking', elapsedMs: 0 })).toBe(true);
    expect(stepDone('right', { pose: pose({ yaw: -30 }), status: 'tracking', elapsedMs: 0 })).toBe(false);
  });
  it('leaning means moving towards the screen (negative z)', () => {
    expect(stepDone('lean', { pose: pose({ z: -0.1 }), status: 'tracking', elapsedMs: 0 })).toBe(false);
    expect(stepDone('lean', { pose: pose({ z: -0.25 }), status: 'tracking', elapsedMs: 0 })).toBe(true);
    expect(stepDone('lean', { pose: pose({ z: 0.3 }), status: 'tracking', elapsedMs: 0 })).toBe(false);
  });
  it('button steps never finish by themselves', () => {
    expect(stepDone('phones', { pose: pose(), status: 'tracking', elapsedMs: 99999 })).toBe(false);
    expect(stepDone('final', { pose: pose(), status: 'tracking', elapsedMs: 99999 })).toBe(false);
  });
});
