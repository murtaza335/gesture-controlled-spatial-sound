import { describe, it, expect } from 'vitest';
import { directionText, heightText, distanceWord, distanceText, positionLine, settingLine, spatialBanner } from '../src/ui/hudText.js';
import { PARAMS } from '../src/audio/params.js';

describe('directionText', () => {
  it('is CENTRE under 10°', () => {
    expect(directionText(0)).toBe('CENTRE');
    expect(directionText(9.9)).toBe('CENTRE');
    expect(directionText(-9.9)).toBe('CENTRE');
  });
  it('switches to a side at exactly 10°', () => {
    expect(directionText(10)).toBe('RIGHT 10°');
    expect(directionText(-10)).toBe('LEFT 10°');
  });
  it('rounds degrees and adds behind past 100°', () => {
    expect(directionText(-60.4)).toBe('LEFT 60°');
    expect(directionText(100)).toBe('RIGHT 100°');
    expect(directionText(101)).toBe('RIGHT 101° behind');
    expect(directionText(-120)).toBe('LEFT 120° behind');
  });
});

describe('heightText', () => {
  it('follows the bands', () => {
    expect(heightText(-10.1)).toBe('low');
    expect(heightText(-10)).toBe('');
    expect(heightText(0)).toBe('');
    expect(heightText(10)).toBe('');
    expect(heightText(10.1)).toBe('slightly up');
    expect(heightText(25)).toBe('slightly up');
    expect(heightText(25.1)).toBe('high');
  });
});

describe('distance', () => {
  it('uses close / mid / far with inclusive mid edges', () => {
    expect(distanceWord(0.99)).toBe('close');
    expect(distanceWord(1)).toBe('mid');
    expect(distanceWord(2.5)).toBe('mid');
    expect(distanceWord(2.51)).toBe('far');
    expect(distanceText(1.2)).toBe('1.2 m (mid)');
  });
});

describe('positionLine', () => {
  it('joins the parts and skips an empty height', () => {
    expect(positionLine({ az: -60, el: 15, dist: 0.8 })).toBe('LEFT 60° · slightly up · 0.8 m (close)');
    expect(positionLine({ az: 0, el: 0, dist: 3 })).toBe('CENTRE · 3.0 m (far)');
  });
});

describe('settingLine', () => {
  it('matches params.js formatting and gives a 0..1 bar', () => {
    const s = settingLine('reverb', 0.48);
    expect(s.label).toBe('Reverb');
    expect(s.text).toBe(PARAMS.reverb.format(0.48));
    expect(s.t).toBeCloseTo(0.48);
    expect(settingLine('bass', 0).t).toBeCloseTo(0.5);
    expect(settingLine('bass', 6).text).toBe('+6.0 dB');
  });
});

describe('spatialBanner', () => {
  it('names the modes', () => {
    expect(spatialBanner('hrtf')).toBe('3D (HRTF)');
    expect(spatialBanner('stereo')).toBe('Plain stereo');
  });
});
