import { describe, it, expect } from 'vitest';
import { STYLE_DEFS, PALETTE_COLORS, COMPONENTS, HEAVIEST_FIRST, FLOOR_MODES, hexToRgb, rgbToHex, shiftHue, resolveColors, componentsOn, lightened, floorMode } from '../src/visuals/roomStyles.js';
import { STYLES, PALETTES, defaults } from '../src/state/djSettings.js';

describe('room styles', () => {
  it('match the styles the settings accept', () => {
    expect(Object.keys(STYLE_DEFS).sort()).toEqual([...STYLES].sort());
  });
  it('each give a yes/no for every part, a known floor and a known palette', () => {
    for (const [id, s] of Object.entries(STYLE_DEFS)) {
      for (const c of COMPONENTS) expect(typeof s.comp[c], `${id}/${c}`).toBe('boolean');
      expect(FLOOR_MODES).toContain(s.floor);
      expect(PALETTE_COLORS[s.palette], id).toBeTruthy();
    }
  });
  it('palettes are valid hex colours and the settings know them', () => {
    for (const [id, cols] of Object.entries(PALETTE_COLORS)) {
      expect(PALETTES).toContain(id);
      for (const c of cols) expect(c).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
  it('the heaviest-first list only names real parts', () => {
    for (const c of HEAVIEST_FIRST) expect(COMPONENTS).toContain(c);
  });
  it('the default (neon) look is today’s club: no new parts', () => {
    const on = componentsOn(defaults().room);
    for (const c of ['crowd', 'discoball', 'heads', 'screen', 'strobe']) expect(on[c]).toBe(false);
    for (const c of ['speakers', 'rings', 'stage', 'around', 'wall', 'lasers', 'haze']) expect(on[c]).toBe(true);
  });
});

describe('colours', () => {
  it('round-trip hex and rgb', () => {
    expect(rgbToHex(hexToRgb('#19e6ff'))).toBe('#19e6ff');
  });
  it('turn the hue: red a third of the way round is green', () => {
    expect(shiftHue('#ff0000', 120)).toBe('#00ff00');
    expect(shiftHue('#ff0000', 360)).toBe('#ff0000');
    expect(shiftHue('#808080', 90)).toBe('#808080');
  });
  it('resolve a palette, or the custom colours', () => {
    const r = defaults().room;
    expect(resolveColors(r).a).toBe('#19e6ff');
    expect(resolveColors({ ...r, palette: 'custom', colorA: '#010203', colorB: '#040506', accent: '#070809' })).toEqual({ a: '#010203', b: '#040506', accent: '#070809' });
  });
});

describe('parts and floor', () => {
  it('user choices beat the style', () => {
    const r = { ...defaults().room, style: 'realistic', comp: { crowd: false, lasers: true } };
    const on = componentsOn(r);
    expect(on.crowd).toBe(false);
    expect(on.lasers).toBe(true);
    expect(on.screen).toBe(true);
  });
  it('lightened drops the heaviest first and stops at the limit', () => {
    const all = Object.fromEntries(COMPONENTS.map((c) => [c, true]));
    const out = lightened(all, HEAVIEST_FIRST.length - 2);
    expect(out.haze).toBe(false);
    expect(out.crowd).toBe(false);
    expect(out.heads).toBe(true);
    expect(out.speakers).toBe(true);
    expect(lightened(all, 99)).toEqual(all);
  });
  it('auto floor follows the style', () => {
    expect(floorMode({ style: 'realistic', floor: 'auto' })).toBe('lit');
    expect(floorMode({ style: 'realistic', floor: 'grid' })).toBe('grid');
  });
});
