import { describe, it, expect } from 'vitest';
import { ENTRY_MODES, normalizeEntry, needsCamera } from '../src/mapping/entryMode.js';

describe('entry modes', () => {
  it('offers head, hands and mouse only', () => {
    expect(ENTRY_MODES.map((m) => m.id)).toEqual(['head', 'hands', 'mouse']);
  });
  it('keeps valid stored choices and falls back to mouse for anything else', () => {
    for (const m of ['head', 'hands', 'mouse']) expect(normalizeEntry(m)).toBe(m);
    for (const bad of [null, undefined, '', 'HEAD', 'gamepad', 7, {}]) expect(normalizeEntry(bad)).toBe('mouse');
  });
  it('only head and hands need the camera', () => {
    expect(needsCamera('head')).toBe(true);
    expect(needsCamera('hands')).toBe(true);
    expect(needsCamera('mouse')).toBe(false);
  });
});
