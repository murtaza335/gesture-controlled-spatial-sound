import { describe, it, expect } from 'vitest';
import { rangeFor, clampPosition, wrapAz, shortestAzDelta } from '../src/mapping/placement.js';
import { CONFIG } from '../src/config.js';

const map = CONFIG.MAP;

describe('wrapAz', () => {
  it('wraps into (-180, 180]', () => {
    expect(wrapAz(190)).toBe(-170);
    expect(wrapAz(-190)).toBe(170);
    expect(wrapAz(360)).toBe(0);
    expect(wrapAz(180)).toBe(180);
    expect(wrapAz(-180)).toBe(180);
  });
  it('shortestAzDelta crosses ±180° the short way', () => {
    expect(shortestAzDelta(170, -170)).toBe(20);
    expect(shortestAzDelta(-170, 170)).toBe(-20);
  });
});

describe('rangeFor', () => {
  it('outside uses the map range', () => {
    const r = rangeFor({ inside: false }, map);
    expect([r.azMin, r.azMax, r.wraps]).toEqual([-90, 90, false]);
  });
  it('inside is the full circle', () => {
    const r = rangeFor({ inside: true }, map);
    expect([r.azMin, r.azMax, r.wraps]).toEqual([-180, 180, true]);
  });
  it('study runs stay at ±90° even inside', () => {
    const r = rangeFor({ inside: true, study: true }, map);
    expect([r.azMin, r.azMax, r.wraps]).toEqual([-90, 90, false]);
  });
});

describe('clampPosition', () => {
  it('clamps outside', () => {
    expect(clampPosition({ az: 150, el: 99, dist: 0 }, rangeFor({}, map))).toEqual({ az: 90, el: map.elMax, dist: map.distMin });
  });
  it('wraps inside, so a sound can pass behind the listener', () => {
    const r = rangeFor({ inside: true }, map);
    expect(clampPosition({ az: 181 }, r).az).toBe(-179);
    expect(clampPosition({ az: 150 }, r).az).toBe(150);
  });
  it('leaves missing fields out', () => {
    expect(clampPosition({ el: 0 }, rangeFor({}, map))).toEqual({ el: 0 });
  });
});
