import { describe, it, expect } from 'vitest';
import { defaults, sanitize, update, load, save, loadMixes, saveMixes, mixSubset, STORAGE_KEY, SCHEMA } from '../src/state/djSettings.js';

const memory = (init = {}) => {
  const m = { ...init };
  return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, _m: m };
};

describe('defaults', () => {
  it('leave the sound and picture exactly as they are today', () => {
    const d = defaults();
    expect(d.speed).toBe(1);
    expect(d.vis.sens).toBe(1);
    expect(d.vis.trim).toEqual({ bass: 1, mid: 1, high: 1 });
    expect(d.spin.on).toBe(false);
    expect(d.mixer.low).toBe(0);
    expect(d.mixer.filter).toBe(0);
    expect(d.mixer.echoMix).toBe(0);
    expect(d.mixer.width).toBe(1);
    expect(d.mixer.kill).toEqual({ low: false, mid: false, high: false });
    expect(d.room.style).toBe('neon');
  });

  it('are valid themselves (sanitizing changes nothing)', () => {
    expect(sanitize(defaults())).toEqual(defaults());
  });

  it('keeps the crossovers where the visuals split the bands today', () => {
    expect(defaults().vis.lowMid).toBe(145);
    expect(defaults().vis.midHigh).toBe(2500);
  });
});

describe('sanitize', () => {
  it('clamps numbers into their range', () => {
    const s = sanitize({ speed: 9, vis: { sens: -4, gate: 5 }, mixer: { low: -99, high: 99 } });
    expect(s.speed).toBe(SCHEMA.speed.max);
    expect(s.vis.sens).toBe(SCHEMA.vis.sens.min);
    expect(s.vis.gate).toBe(SCHEMA.vis.gate.max);
    expect(s.mixer.low).toBe(-24);
    expect(s.mixer.high).toBe(6);
  });

  it('replaces wrong types, NaN and unknown choices with the default', () => {
    const s = sanitize({ speed: 'fast', vis: { sens: NaN, smoothing: 'jelly', auto: 'yes' }, room: { style: 'castle', colorA: 'red', listener: { skin: 3 } } });
    expect(s.speed).toBe(1);
    expect(s.vis.sens).toBe(1);
    expect(s.vis.smoothing).toBe('normal');
    expect(s.vis.auto).toBe(false);
    expect(s.room.style).toBe('neon');
    expect(s.room.colorA).toBe('#19e6ff');
    expect(s.room.listener.skin).toBe('warm');
  });

  it('survives null, strings, arrays and numbers in place of whole sections', () => {
    for (const bad of [null, undefined, 'x', 12, [], { vis: 'no', spin: [], room: 5, mixer: null }]) {
      expect(sanitize(bad)).toEqual(defaults());
    }
  });

  it('drops unknown keys', () => {
    const s = sanitize({ evil: 1, vis: { extra: true } });
    expect(s.evil).toBeUndefined();
    expect(s.vis.extra).toBeUndefined();
  });

  it('keeps good colours (lower-cased) and rejects bad ones', () => {
    expect(sanitize({ room: { colorB: '#AABBCC' } }).room.colorB).toBe('#aabbcc');
    expect(sanitize({ room: { colorB: '#abc' } }).room.colorB).toBe('#ff26b3');
    expect(sanitize({ room: { colorB: 'url(x)' } }).room.colorB).toBe('#ff26b3');
  });

  it('cleans id lists: whole numbers only, no repeats, at most 16', () => {
    const s = sanitize({ spin: { ids: [1, 1, 2.5, -1, 'a', 3, ...Array.from({ length: 40 }, (_, i) => i + 4)] } });
    expect(s.spin.ids.slice(0, 2)).toEqual([1, 3]);
    expect(s.spin.ids.length).toBe(16);
  });

  it('cleans flag maps: valid names and boolean values only', () => {
    const s = sanitize({ vis: { layers: { rings: false, 'bad key!': true, wall: 'no', ok_1: true } } });
    expect(s.vis.layers).toEqual({ rings: false, ok_1: true });
  });

  it('cleans hot cues to 4 slots per track', () => {
    const s = sanitize({ mixer: { cues: { 'Demo Band': [3, -1, 'x', 5.5, 9], '': [1] } } });
    expect(s.mixer.cues).toEqual({ 'Demo Band': [3, null, null, 5.5] });
  });
});

describe('update', () => {
  it('merges nested patches and keeps everything else', () => {
    const a = update(defaults(), { vis: { sens: 2 } });
    const b = update(a, { vis: { trim: { bass: 0.5 } }, speed: 1.25 });
    expect(b.vis.sens).toBe(2);
    expect(b.vis.trim).toEqual({ bass: 0.5, mid: 1, high: 1 });
    expect(b.speed).toBe(1.25);
  });

  it('merges flag maps entry by entry', () => {
    const a = update(defaults(), { vis: { layers: { rings: false } } });
    const b = update(a, { vis: { layers: { wall: false } } });
    expect(b.vis.layers).toEqual({ rings: false, wall: false });
  });

  it('still clamps', () => {
    expect(update(defaults(), { speed: 100 }).speed).toBe(2);
  });
});

describe('load / save', () => {
  it('round-trips', () => {
    const st = memory();
    const s = update(defaults(), { speed: 1.5, room: { style: 'disco' } });
    save(s, st);
    expect(load(st)).toEqual(s);
  });

  it('never starts the orbit by itself on a new visit, but keeps its other settings', () => {
    const st = memory();
    save(update(defaults(), { spin: { on: true, lapS: 8 } }), st);
    const back = load(st);
    expect(back.spin.on).toBe(false);
    expect(back.spin.lapS).toBe(8);
  });

  it('falls back to defaults for missing or corrupt storage', () => {
    expect(load(memory())).toEqual(defaults());
    expect(load(memory({ [STORAGE_KEY]: '{not json' }))).toEqual(defaults());
    expect(load({ getItem: () => { throw new Error('blocked'); } })).toEqual(defaults());
  });

  it('does not throw when saving is blocked', () => {
    expect(() => save(defaults(), { setItem: () => { throw new Error('full'); } })).not.toThrow();
  });
});

describe('saved mixes', () => {
  it('keep the look-and-sound parts, not the room or hot cues', () => {
    const s = update(defaults(), { speed: 1.2, room: { style: 'disco' }, mixer: { low: -6, cues: { A: [1, 2, 3, 4] } } });
    const m = mixSubset(s);
    expect(m.room).toBeUndefined();
    expect(m.mixer.low).toBe(-6);
    expect(m.mixer.cues).toEqual({});
  });

  it('round-trip, trimmed to 12 and with sane names', () => {
    const st = memory();
    const list = Array.from({ length: 15 }, (_, i) => ({ name: `  Mix ${i} with a rather long name indeed `, settings: mixSubset(defaults()) }));
    saveMixes(list, st);
    const back = loadMixes(st);
    expect(back.length).toBe(12);
    expect(back[0].name.length).toBeLessThanOrEqual(24);
  });

  it('ignore junk', () => {
    expect(loadMixes(memory({ 'gsam.djmixes': '{"a":1}' }))).toEqual([]);
    expect(loadMixes(memory({ 'gsam.djmixes': '[{"name":5},{"name":" "},null]' }))).toEqual([]);
  });
});
