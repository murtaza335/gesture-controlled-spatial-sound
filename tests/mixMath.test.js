import { describe, it, expect } from 'vitest';
import { bandDb, filterFreqs, echoSeconds, widthMatrix, isNeutral, tapTempo, beatJumpTo, cueAction, KILL_DB } from '../src/audio/mixMath.js';
import { defaults } from '../src/state/djSettings.js';

describe('mixer maths', () => {
  it('a kill is far below any slider value', () => {
    const m = defaults().mixer;
    expect(bandDb(m, 'low')).toBe(0);
    expect(bandDb({ ...m, low: -3, kill: { ...m.kill, low: true } }, 'low')).toBe(KILL_DB);
  });
  it('the sweep filter is open at 0 and closes the right side', () => {
    expect(filterFreqs(0)).toEqual({ lp: 20000, hp: 10 });
    const dark = filterFreqs(-1);
    expect(dark.lp).toBeCloseTo(200);
    expect(dark.hp).toBe(10);
    const thin = filterFreqs(1);
    expect(thin.hp).toBeCloseTo(8000);
    expect(thin.lp).toBe(20000);
    expect(filterFreqs(-0.5).lp).toBeCloseTo(2000);
  });
  it('echo time follows the beat and the deck speed, or falls back to ms', () => {
    expect(echoSeconds({ beats: '1/4', ms: 375, bpm: 120, speed: 1 })).toBeCloseTo(0.125);
    expect(echoSeconds({ beats: '1', ms: 375, bpm: 120, speed: 2 })).toBeCloseTo(0.25);
    expect(echoSeconds({ beats: '1', ms: 375, bpm: 0, speed: 1 })).toBeCloseTo(0.375);
    expect(echoSeconds({ beats: '2', ms: 1, bpm: 10, speed: 1 })).toBe(2); // capped
    expect(echoSeconds({ beats: '1/8', ms: 1, bpm: 300, speed: 2 })).toBeGreaterThanOrEqual(0.03);
  });
  it('width: 1 is unchanged, 0 is mono', () => {
    expect(widthMatrix(1)).toEqual({ ll: 1, lr: 0, rl: 0, rr: 1 });
    expect(widthMatrix(0)).toEqual({ ll: 0.5, lr: 0.5, rl: 0.5, rr: 0.5 });
    expect(widthMatrix(1.5).lr).toBeCloseTo(-0.25);
  });
  it('knows when nothing is changed', () => {
    const m = defaults().mixer;
    expect(isNeutral(m)).toBe(true);
    for (const patch of [{ low: -1 }, { filter: 0.5 }, { echoMix: 0.1 }, { flangMix: 0.1 }, { width: 0.9 }, { kill: { ...m.kill, mid: true } }]) {
      expect(isNeutral({ ...m, ...patch })).toBe(false);
    }
    expect(isNeutral({ ...m, filter: 0.01 })).toBe(true);
  });
  it('tap tempo averages the last taps and forgets after a pause', () => {
    expect(tapTempo([0])).toBe(0);
    expect(tapTempo([0, 500, 1000, 1500])).toBe(120);
    expect(tapTempo([0, 500, 1000, 5000, 5600, 6200])).toBe(100);
  });
  it('beat jump wraps inside the track and ignores an unknown tempo', () => {
    expect(beatJumpTo(10, 4, 120, 1, 100)).toBeCloseTo(12);
    expect(beatJumpTo(1, -4, 120, 1, 100)).toBeCloseTo(99);
    expect(beatJumpTo(10, 4, 0, 1, 100)).toBe(10);
  });
  it('a hot cue jumps if it is set, else stores', () => {
    expect(cueAction([null, 5.5, null, null], 1)).toEqual({ jump: 5.5 });
    expect(cueAction([null, 5.5, null, null], 0)).toEqual({ set: 0 });
    expect(cueAction(undefined, 2)).toEqual({ set: 2 });
  });
});
