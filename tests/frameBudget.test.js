import { describe, it, expect } from 'vitest';
import { targetFps, createFrameGate, analyseDue } from '../src/perf/frameBudget.js';

const cfg = { MAX_FPS: 60, IDLE_FPS: 30, IDLE_AFTER_MS: 5000 };

/** Simulates `seconds` of a screen at `hz` (with optional jitter); returns the frames drawn per second. */
function drawnFps(hz, fps, seconds = 5, jitterMs = 0) {
  const g = createFrameGate();
  const period = 1000 / hz;
  let drawn = 0;
  const n = Math.round(seconds * hz);
  for (let i = 0; i < n; i++) {
    const jitter = jitterMs ? Math.sin(i * 12.9898) * jitterMs : 0;
    if (g.shouldDraw(i * period + jitter, fps)) drawn++;
  }
  return drawn / seconds;
}

describe('targetFps', () => {
  const base = { playing: false, lastInputAt: 0, now: 10000 };
  it('is idle only when paused with no recent input', () => {
    expect(targetFps(base, cfg)).toBe(30);
    expect(targetFps({ ...base, playing: true }, cfg)).toBe(60);
    expect(targetFps({ ...base, lastInputAt: 6000 }, cfg)).toBe(60);
  });
  it('stays at full rate while recording, a story or a study runs, or something moves by itself', () => {
    for (const k of ['recording', 'storyActive', 'studyActive', 'animating']) expect(targetFps({ ...base, [k]: true }, cfg)).toBe(60);
  });
  it('treats a missing input time as long ago', () => {
    expect(targetFps({ ...base, lastInputAt: undefined }, cfg)).toBe(30);
  });
});

describe('createFrameGate', () => {
  it('draws every refresh on a 60 Hz screen, even with jitter', () => {
    expect(drawnFps(60, 60)).toBeCloseTo(60, 0);
    expect(drawnFps(60, 60, 5, 1)).toBeGreaterThanOrEqual(59);
    expect(drawnFps(60.1, 60)).toBeGreaterThanOrEqual(59.9); // a screen slightly faster than 60 Hz never skips
  });
  it('caps 120 and 144 Hz screens at about 60', () => {
    expect(drawnFps(120, 60)).toBeCloseTo(60, 0);
    const f144 = drawnFps(144, 60);
    expect(f144).toBeGreaterThan(57);
    expect(f144).toBeLessThan(63);
  });
  it('gives about 30 when idle', () => {
    expect(drawnFps(60, 30)).toBeCloseTo(30, 0);
    expect(drawnFps(144, 30)).toBeGreaterThan(28);
    expect(drawnFps(144, 30)).toBeLessThan(32);
  });
  it('never draws two frames in a row on a fast screen after a stall', () => {
    const g = createFrameGate();
    g.shouldDraw(0, 60);
    expect(g.shouldDraw(500, 60)).toBe(true); // after a long stall
    expect(g.shouldDraw(508.3, 60)).toBe(false); // the next 120 Hz refresh is not a catch-up frame
  });
});

describe('analyseDue', () => {
  it('reads every other frame at 60 fps for 30 Hz, even with jitter', () => {
    let lastAt = -Infinity;
    let reads = 0;
    for (let i = 0; i < 600; i++) {
      const t = i / 60 + Math.sin(i * 7.1) * 0.0013; // ± one audio render quantum
      if (analyseDue(t, lastAt, 30)) { lastAt = t; reads++; }
    }
    expect(reads).toBeGreaterThanOrEqual(295);
    expect(reads).toBeLessThanOrEqual(305);
  });
  it('reads every frame at the 30 fps idle rate', () => {
    let lastAt = -Infinity;
    let reads = 0;
    for (let i = 0; i < 300; i++) if (analyseDue(i / 30, lastAt, 30)) { lastAt = i / 30; reads++; }
    expect(reads).toBe(300);
  });
  it('reads again when the clock goes backwards (a new audio context)', () => {
    expect(analyseDue(0.01, 5, 30)).toBe(true);
  });
});
