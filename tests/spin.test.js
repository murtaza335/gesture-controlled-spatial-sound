import { describe, it, expect } from 'vitest';
import { lapSeconds, targetDegPerSec, easeSpeed, waveOffsets, spinnerIds, spreadAz, turned } from '../src/mapping/spin.js';

describe('lapSeconds', () => {
  it('uses the chosen lap time when sync is off, clamped to 4..120 s', () => {
    expect(lapSeconds({ lapS: 20, sync: 'off', bpm: 100 })).toBe(20);
    expect(lapSeconds({ lapS: 1, sync: 'off', bpm: 0 })).toBe(4);
    expect(lapSeconds({ lapS: 999, sync: 'off', bpm: 0 })).toBe(120);
  });

  it('locks to the beat: N bars of 4 beats at the tempo', () => {
    // 100 BPM: one bar = 2.4 s
    expect(lapSeconds({ lapS: 20, sync: '2', bpm: 100 })).toBeCloseTo(4.8);
    expect(lapSeconds({ lapS: 20, sync: '4', bpm: 100 })).toBeCloseTo(9.6);
    expect(lapSeconds({ lapS: 20, sync: '8', bpm: 100 })).toBeCloseTo(19.2);
  });

  it('follows the playing speed', () => {
    expect(lapSeconds({ lapS: 20, sync: '4', bpm: 100, speed: 2 })).toBeCloseTo(4.8);
  });

  it('falls back to the chosen lap time when the tempo is unknown', () => {
    expect(lapSeconds({ lapS: 30, sync: '4', bpm: 0 })).toBe(30);
  });
});

describe('targetDegPerSec', () => {
  it('is 360 / lap, signed by direction, and 0 when off', () => {
    expect(targetDegPerSec({ on: true, lapSec: 20, dir: 'cw' })).toBeCloseTo(18);
    expect(targetDegPerSec({ on: true, lapSec: 20, dir: 'ccw' })).toBeCloseTo(-18);
    expect(targetDegPerSec({ on: false, lapSec: 20 })).toBe(0);
  });

  it('is capped at 10 deg/s under reduced motion, either way round', () => {
    expect(targetDegPerSec({ on: true, lapSec: 4, dir: 'cw', reduced: true })).toBe(10);
    expect(targetDegPerSec({ on: true, lapSec: 4, dir: 'ccw', reduced: true })).toBe(-10);
    expect(targetDegPerSec({ on: true, lapSec: 120, dir: 'cw', reduced: true })).toBeCloseTo(3);
  });
});

describe('easeSpeed', () => {
  it('approaches the target without jumping or overshooting', () => {
    let v = 0;
    const out = [];
    for (let i = 0; i < 300; i++) { v = easeSpeed(v, 18, 1 / 60); out.push(v); }
    expect(out[0]).toBeLessThan(1);
    expect(Math.max(...out)).toBeLessThanOrEqual(18);
    expect(out[299]).toBeCloseTo(18, 1);
    expect(out.every((x, i) => i === 0 || x >= out[i - 1])).toBe(true);
  });

  it('slows to a stop', () => {
    let v = 18;
    for (let i = 0; i < 600; i++) v = easeSpeed(v, 0, 1 / 60);
    expect(Math.abs(v)).toBeLessThan(0.01);
  });
});

describe('waveOffsets', () => {
  it('is zero unless switched on', () => {
    expect(waveOffsets(1.3, {})).toEqual({ el: 0, dist: 0 });
  });
  it('height is ±15° and has one cycle per lap', () => {
    expect(waveOffsets(Math.PI / 2, { heightWave: true }).el).toBeCloseTo(15);
    expect(waveOffsets(2 * Math.PI, { heightWave: true }).el).toBeCloseTo(0);
  });
  it('distance breathes within ±0.5 m', () => {
    for (let a = 0; a < 7; a += 0.3) expect(Math.abs(waveOffsets(a, { distBreathe: true }).dist)).toBeLessThanOrEqual(0.5 + 1e-9);
  });
});

describe('spinnerIds', () => {
  const sources = [{ id: 0 }, { id: 1 }, { id: 2 }, { id: 200 }];
  it('all, focused and chosen', () => {
    expect(spinnerIds({ who: 'all', ids: [] }, sources, 1, null)).toEqual([0, 1, 2, 200]);
    expect(spinnerIds({ who: 'focused', ids: [] }, sources, 2, null)).toEqual([2]);
    expect(spinnerIds({ who: 'chosen', ids: [1, 200, 7] }, sources, 0, null)).toEqual([1, 200]);
  });
  it('leaves a held sound alone', () => {
    expect(spinnerIds({ who: 'all', ids: [] }, sources, 0, 1)).toEqual([0, 2, 200]);
  });
});

describe('spreadAz', () => {
  it('spaces sounds evenly round the circle', () => {
    expect(spreadAz(4, 0)).toEqual([0, 90, 180, -90]);
    expect(spreadAz(3, 30).map(Math.round)).toEqual([30, 150, -90]);
  });
  it('handles a single sound and none', () => {
    expect(spreadAz(1, 45)).toEqual([45]);
    expect(spreadAz(0)).toEqual([]);
  });
});

describe('turned', () => {
  it('wraps past ±180', () => {
    expect(turned(170, 20)).toBe(-170);
    expect(turned(-170, -20)).toBe(170);
    expect(turned(10, 5)).toBe(15);
  });
});
