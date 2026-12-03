import { describe, it, expect } from 'vitest';
import { PRESETS, WORLDS, OUTPUTS, resolvePreset, presetById } from '../src/presets.js';

const TRACKS = [{ name: 'Demo Band' }, { name: 'Rain and Bells' }, { name: 'Test Noise' }, { name: 'Night Garden' }];

describe('PRESETS', () => {
  it('each has a unique id and valid world, output and room level', () => {
    expect(new Set(PRESETS.map((p) => p.id)).size).toBe(PRESETS.length);
    for (const p of PRESETS) {
      expect(WORLDS).toContain(p.world);
      expect(OUTPUTS).toContain(p.output);
      expect(p.room).toBeGreaterThanOrEqual(0);
      expect(p.room).toBeLessThanOrEqual(1);
      expect(p.label.length).toBeGreaterThan(0);
    }
  });

  it('only use tracks that exist', () => {
    for (const p of PRESETS) expect(TRACKS.map((t) => t.name)).toContain(p.track);
  });

  it('matches the table in the plan', () => {
    const by = Object.fromEntries(PRESETS.map((p) => [p.id, p]));
    expect(by.club).toMatchObject({ world: 'dj', track: 'Demo Band', output: 'speakers' });
    expect(by.forest).toMatchObject({ world: 'lake', track: 'Night Garden', output: 'orbs' });
    expect(by.cathedral).toMatchObject({ world: 'hall', track: 'Rain and Bells', output: 'orbs' });
  });
});

describe('resolvePreset', () => {
  it('finds the track by name', () => {
    const r = resolvePreset(presetById('forest'), TRACKS);
    expect(r.trackIndex).toBe(3);
    expect(r.world).toBe('lake');
    expect(r.notes).toEqual([]);
  });

  it('keeps the current music when the track is missing', () => {
    const r = resolvePreset(presetById('forest'), [{ name: 'Demo Band' }]);
    expect(r.trackIndex).toBe(null);
    expect(r.notes.length).toBe(1);
  });

  it('keeps speakers in the club, with 3D sound, outside study runs', () => {
    expect(resolvePreset(presetById('club'), TRACKS).output).toBe('speakers');
    expect(resolvePreset(presetById('club'), TRACKS, { spatialMode: 'stereo' }).output).toBe('orbs');
    expect(resolvePreset(presetById('club'), TRACKS, { studyRunning: true }).output).toBe('orbs');
    expect(resolvePreset({ ...presetById('club'), world: 'hall' }, TRACKS).output).toBe('orbs');
  });

  it('presetById returns null for an unknown id', () => {
    expect(presetById('nope')).toBe(null);
  });
});
