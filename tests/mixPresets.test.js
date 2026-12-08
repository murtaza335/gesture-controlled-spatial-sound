import { describe, it, expect } from 'vitest';
import { MIX_PRESETS, mixPreset, matchPreset } from '../src/dj/mixPresets.js';
import { defaults, update } from '../src/state/djSettings.js';

describe('mix presets', () => {
  it('each one is already valid: the settings check changes nothing', () => {
    for (const p of MIX_PRESETS) {
      const patch = mixPreset(p.id);
      const after = update(defaults(), { mixer: patch }).mixer;
      for (const [k, v] of Object.entries(patch)) expect(after[k], `${p.id}.${k}`).toEqual(v);
    }
  });

  it('Flat is every effect off', () => {
    const { cues: _c, bpm: _b, ...neutral } = defaults().mixer;
    expect(mixPreset('flat')).toEqual(neutral);
    expect(matchPreset(defaults().mixer)).toBe('flat');
  });

  it('a loaded preset lights up, and a turned knob makes it a custom mix', () => {
    for (const p of MIX_PRESETS) {
      const m = update(defaults(), { mixer: mixPreset(p.id) }).mixer;
      expect(matchPreset(m)).toBe(p.id);
      expect(matchPreset({ ...m, res: m.res + 0.5 })).toBe(null);
    }
  });

  it('leaves the tempo and hot cues alone and ignores unknown ids', () => {
    expect(mixPreset('bass')).not.toHaveProperty('bpm');
    expect(mixPreset('bass')).not.toHaveProperty('cues');
    expect(mixPreset('nope')).toBe(null);
  });

  it('ids are unique', () => {
    expect(new Set(MIX_PRESETS.map((p) => p.id)).size).toBe(MIX_PRESETS.length);
  });
});
