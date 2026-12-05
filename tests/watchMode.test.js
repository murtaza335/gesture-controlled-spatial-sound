import { describe, it, expect } from 'vitest';
import { islandState, WATCH_HIDE_AFTER_MS, WATCH_ROOMS } from '../src/ui/watchMode.js';

describe('Watch mode island', () => {
  it('is fully visible right after input and stays so for 2 s', () => {
    expect(islandState(1000, 1000).alpha).toBe(1);
    expect(islandState(1000 + WATCH_HIDE_AFTER_MS, 1000).alpha).toBe(1);
  });
  it('fades out after that and then hides the pointer too', () => {
    const mid = islandState(1000 + WATCH_HIDE_AFTER_MS + 200, 1000);
    expect(mid.alpha).toBeGreaterThan(0);
    expect(mid.alpha).toBeLessThan(1);
    expect(mid.hideCursor).toBe(false);
    const gone = islandState(1000 + WATCH_HIDE_AFTER_MS + 1000, 1000);
    expect(gone.alpha).toBe(0);
    expect(gone.hideCursor).toBe(true);
    expect(gone.interactive).toBe(false);
  });
  it('never hides while a sound is held', () => {
    expect(islandState(99999, 0, { busy: true }).alpha).toBe(1);
  });
  it('cuts instantly with reduced motion', () => {
    expect(islandState(1000 + WATCH_HIDE_AFTER_MS + 5, 1000, { reducedMotion: true }).alpha).toBe(0);
  });
  it('offers the three rooms the app has', () => {
    expect(WATCH_ROOMS.map((r) => r.id)).toEqual(['dj', 'lake', 'hall']);
  });
});
