import { describe, it, expect } from 'vitest';
import { worldsToDispose, KEEP_HIDDEN_MS } from '../src/visuals/worldCache.js';

describe('worldsToDispose', () => {
  it('keeps a world that was hidden recently', () => {
    expect(worldsToDispose({ lake: 1000 }, 1000 + KEEP_HIDDEN_MS - 1)).toEqual([]);
  });

  it('names a world hidden for 30 s or more', () => {
    expect(worldsToDispose({ lake: 1000 }, 1000 + KEEP_HIDDEN_MS)).toEqual(['lake']);
  });

  it('only names the ones that are old enough', () => {
    expect(worldsToDispose({ lake: 0, dj: 25000 }, 31000).sort()).toEqual(['lake']);
  });

  it('has nothing to say when nothing is hidden', () => {
    expect(worldsToDispose({}, 1e9)).toEqual([]);
  });
});
