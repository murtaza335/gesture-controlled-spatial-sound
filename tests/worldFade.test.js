import { describe, it, expect } from 'vitest';
import { createWorldFade, FADE_MS } from '../src/visuals/worldFade.js';

/** Runs the fade at 60 Hz from t0; returns what each frame said. */
function run(f, from, to) {
  const out = [];
  for (let t = from; t <= to; t += 16) out.push({ t, ...f.update(t) });
  return out;
}

describe('worldFade', () => {
  it('does nothing until asked', () => {
    const f = createWorldFade();
    const r = run(f, 0, 1000);
    expect(r.every((x) => x.alpha === 0 && x.swap === null)).toBe(true);
    expect(f.busy).toBe(false);
  });

  it('goes dark over 300 ms, swaps once at full dark, then comes back over 300 ms', () => {
    const f = createWorldFade();
    f.request('lake', 0);
    const r = run(f, 0, 2 * FADE_MS + 100);
    const swaps = r.filter((x) => x.swap);
    expect(swaps).toHaveLength(1);
    expect(swaps[0].swap).toBe('lake');
    expect(swaps[0].alpha).toBe(1);
    expect(swaps[0].t).toBeGreaterThanOrEqual(FADE_MS);
    expect(swaps[0].t).toBeLessThanOrEqual(FADE_MS + 16);
    expect(Math.max(...r.map((x) => x.alpha))).toBe(1);
    expect(r[r.length - 1].alpha).toBe(0);
    expect(f.busy).toBe(false);
  });

  it('a second request while fading out changes the destination, not the number of swaps', () => {
    const f = createWorldFade();
    f.request('lake', 0);
    run(f, 0, 100);
    f.request('hall', 120);
    const swaps = run(f, 120, 1000).filter((x) => x.swap);
    expect(swaps.map((x) => x.swap)).toEqual(['hall']);
  });

  it('can be cancelled', () => {
    const f = createWorldFade();
    f.request('lake', 0);
    run(f, 0, 100);
    f.cancel();
    expect(f.busy).toBe(false);
    expect(f.update(5000)).toEqual({ alpha: 0, swap: null });
  });
});
