import { describe, it, expect } from 'vitest';
import { bandIndexForHz, bandRanges, buildVisCfg, shapeLevel, shapeBand, meanBands, approach, createAutoGain, DEFAULT_VIS, SMOOTHING, AUTO } from '../src/visuals/reactivity.js';
import { defaults } from '../src/state/djSettings.js';

describe('band ranges', () => {
  it('the default crossovers land on the split the visuals always used (16 and 45)', () => {
    expect(bandRanges({ lowMid: 145, midHigh: 2500 })).toEqual({ bassEnd: 16, midEnd: 45 });
  });

  it('moving a crossover moves the split, and Mid never collapses', () => {
    expect(bandRanges({ lowMid: 300, midHigh: 2500 }).bassEnd).toBeGreaterThan(16);
    expect(bandRanges({ lowMid: 80, midHigh: 2500 }).bassEnd).toBeLessThan(16);
    const r = bandRanges({ lowMid: 300, midHigh: 1000 });
    expect(r.midEnd).toBeGreaterThan(r.bassEnd);
  });

  it('band index grows with frequency', () => {
    expect(bandIndexForHz(30)).toBeCloseTo(0);
    expect(bandIndexForHz(16000)).toBeCloseTo(64);
    expect(bandIndexForHz(1000)).toBeGreaterThan(bandIndexForHz(100));
  });
});

describe('defaults leave the picture unchanged', () => {
  it('buildVisCfg of the default settings equals DEFAULT_VIS', () => {
    const cfg = buildVisCfg(defaults().vis);
    expect(cfg).toEqual({ ...DEFAULT_VIS, trim: { ...DEFAULT_VIS.trim } });
  });

  it('shapeLevel and shapeBand are the identity', () => {
    for (const v of [0, 0.1, 0.5, 0.99, 1]) {
      expect(shapeLevel(v, DEFAULT_VIS)).toBeCloseTo(v, 10);
      expect(shapeBand(v, 3, DEFAULT_VIS)).toBeCloseTo(v, 10);
      expect(shapeBand(v, 60, DEFAULT_VIS)).toBeCloseTo(v, 10);
    }
  });

  it('smoothing "normal" is the old rise 30 / fall 6', () => {
    expect(SMOOTHING.normal).toEqual({ rise: 30, fall: 6 });
  });
});

describe('sensitivity, gate and trim', () => {
  it('sensitivity scales and clamps at 1', () => {
    expect(shapeLevel(0.2, { sens: 2 })).toBeCloseTo(0.4);
    expect(shapeLevel(0.8, { sens: 3 })).toBe(1);
    expect(shapeLevel(0.4, { sens: 0.25 })).toBeCloseTo(0.1);
  });

  it('the gate ignores quiet hiss and rescales the rest to 0..1', () => {
    expect(shapeLevel(0.05, { gate: 0.1 })).toBe(0);
    expect(shapeLevel(1, { gate: 0.1 })).toBeCloseTo(1);
    expect(shapeLevel(0.55, { gate: 0.1 })).toBeCloseTo(0.5);
  });

  it('trim applies by range: bass, mid, high', () => {
    const cfg = { ...DEFAULT_VIS, trim: { bass: 0, mid: 1, high: 2 } };
    expect(shapeBand(0.4, 0, cfg)).toBe(0);
    expect(shapeBand(0.4, 20, cfg)).toBeCloseTo(0.4);
    expect(shapeBand(0.4, 50, cfg)).toBeCloseTo(0.8);
  });

  it('under reduced motion sensitivity never goes above 100%', () => {
    const v = { ...defaults().vis, sens: 3 };
    expect(buildVisCfg(v, { reduced: true }).sens).toBe(1);
    expect(buildVisCfg(v, { reduced: false }).sens).toBe(3);
    expect(buildVisCfg({ ...v, sens: 0.5 }, { reduced: true }).sens).toBe(0.5);
  });

  it('meanBands averages a range', () => {
    expect(meanBands([0, 1, 1, 0], 1, 3)).toBe(1);
    expect(meanBands([0.2, 0.4], 0, 2)).toBeCloseTo(0.3);
  });
});

describe('approach', () => {
  const cfg = { rise: 30, fall: 6 };
  it('rises faster than it falls', () => {
    const up = approach(0, 1, cfg, 0.05);
    const down = 1 - approach(1, 0, cfg, 0.05);
    expect(up).toBeGreaterThan(down);
  });
  it('slow smoothing falls slower than fast', () => {
    expect(approach(1, 0, SMOOTHING.slow, 0.1)).toBeGreaterThan(approach(1, 0, SMOOTHING.fast, 0.1));
  });
});

describe('automatic level', () => {
  it('lifts a quiet track', () => {
    const a = createAutoGain();
    for (let i = 0; i < 600; i++) a.update(0.1, 1 / 60);
    expect(a.gain).toBeGreaterThan(2);
    expect(a.gain).toBeLessThanOrEqual(AUTO.MAX_GAIN);
  });

  it('leaves a loud track alone (never below 1)', () => {
    const a = createAutoGain();
    for (let i = 0; i < 600; i++) a.update(0.9, 1 / 60);
    expect(a.gain).toBeCloseTo(1, 1);
  });

  it('on silence it stays capped instead of exploding', () => {
    const a = createAutoGain();
    for (let i = 0; i < 6000; i++) a.update(0, 1 / 60);
    expect(a.gain).toBeLessThanOrEqual(AUTO.MAX_GAIN + 1e-9);
  });

  it('reset returns to 1', () => {
    const a = createAutoGain();
    for (let i = 0; i < 600; i++) a.update(0.1, 1 / 60);
    a.reset();
    expect(a.gain).toBe(1);
  });
});
