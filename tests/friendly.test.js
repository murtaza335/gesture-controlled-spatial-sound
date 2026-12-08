import { describe, it, expect } from 'vitest';
import { pickInputSource, createNoHandNudge } from '../src/mapping/inputSource.js';
import { createTips, TIPS, TIPS_KEY } from '../src/ui/tips.js';
import { cameraStatus, cameraUseLabel } from '../src/input/cameraStatus.js';

describe('pickInputSource (hands and mouse together)', () => {
  it('the hand leads while the mouse rests', () => {
    expect(pickInputSource({ current: 'mouse', mouseActive: false, busy: false })).toBe('camera');
  });
  it('the mouse takes over while it is used', () => {
    expect(pickInputSource({ current: 'camera', mouseActive: true, busy: false })).toBe('mouse');
  });
  it('never swaps in the middle of a grab or setting change', () => {
    expect(pickInputSource({ current: 'camera', mouseActive: true, busy: true })).toBe('camera');
    expect(pickInputSource({ current: 'mouse', mouseActive: false, busy: true })).toBe('mouse');
  });
  it('calibration always measures the real hand', () => {
    expect(pickInputSource({ current: 'mouse', mouseActive: true, busy: true, calibrating: true })).toBe('camera');
  });
});

describe('createNoHandNudge', () => {
  const run = (n, steps) => steps.map((s) => n.update({ watching: true, handSeen: false, mouseActive: false, ...s }));
  it('nudges once after a few seconds without a hand', () => {
    const n = createNoHandNudge({ afterMs: 5000, againMs: 20000 });
    expect(run(n, [{ now: 0 }, { now: 4000 }, { now: 5000 }, { now: 9000 }, { now: 60000 }])).toEqual([false, false, true, false, false]);
  });
  it('not while the mouse is in use, a hand is seen, or the camera is off', () => {
    const n = createNoHandNudge({ afterMs: 1000 });
    expect(run(n, [{ now: 0, mouseActive: true }, { now: 5000, mouseActive: true }])).toEqual([false, false]);
    expect(run(n, [{ now: 0, handSeen: true }, { now: 5000, handSeen: true }])).toEqual([false, false]);
    expect(run(n, [{ now: 0, watching: false }, { now: 5000, watching: false }])).toEqual([false, false]);
  });
  it('after a hand was seen and lost again, nudges again once the quiet time has passed', () => {
    const n = createNoHandNudge({ afterMs: 1000, againMs: 10000 });
    expect(run(n, [{ now: 0 }, { now: 1000 }])).toEqual([false, true]);
    run(n, [{ now: 2000, handSeen: true }]);
    expect(run(n, [{ now: 3000 }, { now: 4000 }])).toEqual([false, false]); // too soon after the last nudge
    expect(run(n, [{ now: 12000 }])).toEqual([true]);
  });
});

describe('first-time tips', () => {
  const memory = () => {
    const m = new Map();
    return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  };
  it('shows each tip once, then never again', () => {
    const t = createTips({ storage: memory() });
    expect(t.take('spin')).toBe(TIPS.spin);
    expect(t.take('spin')).toBeNull();
  });
  it('remembers across reloads', () => {
    const storage = memory();
    createTips({ storage }).take('clone');
    expect(JSON.parse(storage.getItem(TIPS_KEY))).toContain('clone');
    expect(createTips({ storage }).take('clone')).toBeNull();
  });
  it('unknown ids and no id give nothing', () => {
    const t = createTips({ storage: memory() });
    expect(t.take('nope')).toBeNull();
    expect(t.take(null)).toBeNull();
  });
  it('reset brings them all back', () => {
    const t = createTips({ storage: memory() });
    t.take('world');
    t.reset();
    expect(t.take('world')).toBe(TIPS.world);
  });
  it('works with storage blocked', () => {
    const t = createTips({ storage: { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } } });
    expect(t.take('skip')).toBe(TIPS.skip);
  });
  it('every tip is short enough to read in a few seconds', () => {
    for (const t of Object.values(TIPS)) {
      expect(t.text.length).toBeLessThan(200);
      expect(t.title.length).toBeLessThan(30);
      expect(t.icon).toBeTruthy();
    }
  });
});

describe('camera wording says who has the camera', () => {
  it('the preview label', () => {
    expect(cameraUseLabel({ inputMode: 'camera', headOn: false })).toMatch(/Hands/);
    expect(cameraUseLabel({ inputMode: 'mouse', headOn: true })).toMatch(/Head tracking.*hands paused/);
    expect(cameraUseLabel({ inputMode: 'mouse', headOn: false })).toBe('Mouse mode');
  });
  it('the toolbar button title', () => {
    const base = { supported: true, hasDevice: true, permission: 'granted', busy: false };
    expect(cameraStatus({ ...base, on: true, use: 'head' }).title).toMatch(/head/);
    expect(cameraStatus({ ...base, on: true }).title).toMatch(/hands/);
    expect(cameraStatus({ ...base, on: false }).title).toMatch(/mouse keeps working/);
  });
});
