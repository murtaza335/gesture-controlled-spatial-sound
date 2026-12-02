import { describe, it, expect } from 'vitest';
import { speakerGains, SPEAKER_LAYOUT } from '../src/audio/speakerLayout.js';

describe('speakerGains', () => {
  it('has constant power at every direction, including across ±180°', () => {
    for (let az = -360; az <= 360; az += 1.5) {
      const g = speakerGains(az);
      expect(g).toHaveLength(SPEAKER_LAYOUT.length);
      const p = g.reduce((s, v) => s + v * v, 0);
      expect(Math.abs(p - 1)).toBeLessThan(1e-9);
    }
  });

  it('uses at most two speakers', () => {
    for (let az = -180; az < 180; az += 3.7) {
      expect(speakerGains(az).filter((v) => v > 1e-9).length).toBeLessThanOrEqual(2);
    }
  });

  it('plays only the speaker a sound sits exactly on', () => {
    SPEAKER_LAYOUT.forEach((s, i) => {
      const g = speakerGains(s.az);
      expect(g[i]).toBeCloseTo(1, 9);
    });
  });

  it('is smooth: no jump larger than a small step between neighbouring angles', () => {
    let prev = speakerGains(-180);
    for (let az = -179; az <= 180; az += 1) {
      const g = speakerGains(az);
      for (let i = 0; i < g.length; i++) expect(Math.abs(g[i] - prev[i])).toBeLessThan(0.12);
      prev = g;
    }
  });

  it('directly behind is shared by the two rear speakers equally', () => {
    const g = speakerGains(180);
    expect(g[0]).toBeCloseTo(g[5], 9);
    expect(g[0]).toBeGreaterThan(0.5);
  });
});
