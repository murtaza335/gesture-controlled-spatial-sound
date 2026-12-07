import { describe, it, expect } from 'vitest';
import { createInFlight, wanted, nextTs, createSampleSlot, createRateMeter } from '../src/input/framePump.js';

describe('createInFlight', () => {
  it('lets one frame through and drops the rest until it comes back', () => {
    const f = createInFlight();
    expect(f.trySend(0)).toBe(true);
    expect(f.busy).toBe(true);
    expect(f.trySend(33)).toBe(false); // dropped, not queued
    expect(f.trySend(66)).toBe(false);
    f.done();
    expect(f.trySend(70)).toBe(true);
  });
  it('a frame that never comes back is given up on', () => {
    const f = createInFlight();
    f.trySend(0);
    expect(f.trySend(999, 1000)).toBe(false);
    expect(f.trySend(1000, 1000)).toBe(true);
  });
  it('a worker slower than the camera halves the rate instead of building a queue', () => {
    const f = createInFlight();
    let sent = 0;
    let backAt = Infinity;
    for (let t = 0; t < 1000; t += 33) {
      if (t >= backAt) { f.done(); backAt = Infinity; }
      if (f.trySend(t)) { sent++; backAt = t + 50; } // 50 ms per detection, frames every 33 ms
    }
    expect(sent).toBeGreaterThan(14);
    expect(sent).toBeLessThanOrEqual(16);
  });
});

describe('wanted', () => {
  it('is true only shortly after a poll', () => {
    expect(wanted(1000, 1100)).toBe(true);
    expect(wanted(1000, 1250)).toBe(true);
    expect(wanted(1000, 1300)).toBe(false);
  });
});

describe('nextTs', () => {
  it('strictly increases, even when the clock repeats', () => {
    expect(nextTs(0, 100)).toBe(100);
    expect(nextTs(100, 100)).toBe(101);
    expect(nextTs(101, 50)).toBe(102);
  });
});

describe('createSampleSlot', () => {
  it('gives each face result exactly once', () => {
    const s = createSampleSlot();
    expect(s.take()).toEqual({ fresh: false, pose: null });
    const pose = { yaw: 10 };
    s.put(pose);
    expect(s.take()).toEqual({ fresh: true, pose });
    expect(s.take()).toEqual({ fresh: false, pose: null });
  });
  it('a frame with no face is fresh with a null pose', () => {
    const s = createSampleSlot();
    s.put(null);
    expect(s.take()).toEqual({ fresh: true, pose: null });
  });
  it('keeps only the newest result between polls', () => {
    const s = createSampleSlot();
    s.put({ yaw: 1 });
    s.put({ yaw: 2 });
    expect(s.take().pose).toEqual({ yaw: 2 });
    expect(s.take().fresh).toBe(false);
  });
});

describe('createRateMeter', () => {
  it('reports results per second', () => {
    const r = createRateMeter();
    for (let t = 0; t <= 2000; t += 1000 / 30) r.tick(t);
    expect(r.rate).toBeGreaterThan(29);
    expect(r.rate).toBeLessThan(31.5);
  });
});
