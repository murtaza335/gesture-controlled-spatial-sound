import { describe, it, expect } from 'vitest';
import { controlsAlpha, HIDE_AFTER_MS, FADE_MS } from '../src/visuals/controlsFade.js';

describe('controlsAlpha', () => {
  it('is fully visible during the first 3 seconds', () => {
    expect(controlsAlpha(1000, 1000)).toBe(1);
    expect(controlsAlpha(1000 + HIDE_AFTER_MS, 1000)).toBe(1);
  });

  it('fades out after that and is gone once the fade is over', () => {
    const mid = controlsAlpha(1000 + HIDE_AFTER_MS + FADE_MS / 2, 1000);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    expect(controlsAlpha(1000 + HIDE_AFTER_MS + FADE_MS, 1000)).toBe(0);
    expect(controlsAlpha(1e9, 1000)).toBe(0);
  });

  it('stays visible while something is held or adjusted', () => {
    expect(controlsAlpha(1e9, 0, { busy: true })).toBe(1);
  });

  it('comes straight back on new input', () => {
    expect(controlsAlpha(20000, 20000)).toBe(1);
  });
});
