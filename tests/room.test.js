import { describe, it, expect } from 'vitest';
import { reflections, bandEnvelope, ROOMS } from '../src/audio/room.js';

describe('reflections', () => {
  const r = reflections({ w: 10, d: 20, h: 5 }, 0.4);
  const by = (n) => r.find((x) => x.name === n);

  it('returns six reflections, one per wall', () => {
    expect(r.map((x) => x.name).sort()).toEqual(['back', 'ceiling', 'floor', 'front', 'left', 'right']);
  });

  it('each comes from its wall', () => {
    expect(by('left').az).toBe(-90);
    expect(by('right').az).toBe(90);
    expect(by('front').az).toBe(0);
    expect(by('back').az).toBe(180);
    expect(by('floor').el).toBe(-90);
    expect(by('ceiling').el).toBe(90);
  });

  it('a farther wall arrives later', () => {
    expect(by('front').delayMs).toBeGreaterThan(by('left').delayMs);
    expect(by('left').delayMs).toBeGreaterThan(0);
  });

  it('gains stay in 0..1 and softer walls are quieter', () => {
    for (const x of r) {
      expect(x.gain).toBeGreaterThanOrEqual(0);
      expect(x.gain).toBeLessThanOrEqual(1);
    }
    const soft = reflections({ w: 10, d: 20, h: 5 }, 0.9);
    r.forEach((x, i) => expect(soft[i].gain).toBeLessThanOrEqual(x.gain));
  });

  it('a bigger room has later echoes', () => {
    const big = reflections({ w: 40, d: 40, h: 20 }, 0.4);
    expect(big.find((x) => x.name === 'left').delayMs).toBeGreaterThan(by('left').delayMs);
  });

  it('every world room is well formed', () => {
    for (const room of Object.values(ROOMS)) {
      expect(reflections(room.size, room.absorption)).toHaveLength(6);
      expect(room.tailSeconds).toBeGreaterThan(0);
    }
  });
});

describe('bandEnvelope', () => {
  it('starts at 1, falls, and is 0 after the band is over', () => {
    expect(bandEnvelope(0, 1)).toBe(1);
    expect(bandEnvelope(0.5, 1)).toBeLessThan(1);
    expect(bandEnvelope(1, 1)).toBe(0);
  });
  it('a shorter band decays faster at the same time', () => {
    expect(bandEnvelope(0.3, 0.5)).toBeLessThan(bandEnvelope(0.3, 2));
  });
});

import { renderTail } from '../src/audio/impulse.js';

describe('renderTail', () => {
  function seeded(seed = 7) {
    let s = seed;
    return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  }
  const sr = 8000;
  const [l, r] = renderTail(sr, 1, { low: 1, mid: 0.6, high: 0.2 }, seeded());

  it('is the right length, stays inside full scale and peaks at 0.5', () => {
    expect(l.length).toBe(sr);
    expect(Math.max(...l.map(Math.abs), ...r.map(Math.abs))).toBeCloseTo(0.5, 3);
  });
  it('left and right are different noise', () => {
    let same = 0;
    for (let i = 0; i < 1000; i++) if (l[i] === r[i]) same++;
    expect(same).toBeLessThan(5);
  });
  it('fades out: the end is much quieter than the start', () => {
    const rms = (a, b) => Math.sqrt(l.slice(a, b).reduce((s, v) => s + v * v, 0) / (b - a));
    expect(rms(sr * 0.9, sr)).toBeLessThan(rms(0, sr * 0.1) * 0.2);
  });
});

import { roomSendScale } from '../src/audio/room.js';

describe('roomSendScale', () => {
  it('near sounds are drier than far ones, within bounds', () => {
    expect(roomSendScale(0.5)).toBeCloseTo(0.4, 9);
    expect(roomSendScale(5)).toBeCloseTo(2.5, 9);
    expect(roomSendScale(1)).toBeLessThan(roomSendScale(3));
    expect(roomSendScale(0)).toBeCloseTo(0.4, 9);
    expect(roomSendScale(99)).toBeCloseTo(2.5, 9);
  });
});
