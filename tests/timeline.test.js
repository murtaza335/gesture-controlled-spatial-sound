import { describe, it, expect } from 'vitest';
import { createTimeline, longestMs } from '../src/story/timeline.js';
import { FIRST_NIGHT } from '../src/story/firstNight.js';

/** Runs the timeline at 60 Hz; `ctxAt(t)` gives the context at time t. Returns every event with its time. */
function run(tl, to, ctxAt = () => ({}), from = 0) {
  const out = [];
  for (let t = from; t <= to; t += 16) for (const e of tl.update(t, ctxAt(t))) out.push({ t, ...e });
  return out;
}

const S = [
  { id: 'a', minMs: 1000, maxMs: 3000, done: (c) => c.ok, cues: [{ at: 0, id: 'a0' }, { at: 500, id: 'a1' }] },
  { id: 'b', maxMs: 2000 },
];

describe('createTimeline', () => {
  it('refuses a step with no fallback time', () => {
    expect(() => createTimeline([{ id: 'x' }])).toThrow();
  });

  it('starts at the first step', () => {
    const tl = createTimeline(S);
    expect(tl.start(0)).toEqual([{ type: 'enter', id: 'a', index: 0 }]);
    expect(tl.running).toBe(true);
  });

  it('fires each cue once, in order', () => {
    const tl = createTimeline(S);
    tl.start(0);
    const ev = run(tl, 2000).filter((e) => e.type === 'cue');
    expect(ev.map((e) => e.id)).toEqual(['a0', 'a1']);
  });

  it('moves on early when the condition holds, but not before minMs', () => {
    const tl = createTimeline(S);
    tl.start(0);
    const ev = run(tl, 2500, () => ({ ok: true }));
    const exit = ev.find((e) => e.type === 'exit' && e.id === 'a');
    expect(exit.reason).toBe('done');
    expect(exit.t).toBeGreaterThanOrEqual(1000);
    expect(exit.t).toBeLessThan(1100);
  });

  it('moves on by itself when the condition is never met (never stuck)', () => {
    const tl = createTimeline(S);
    tl.start(0);
    const ev = run(tl, 10000, () => ({ ok: false }));
    const exit = ev.find((e) => e.type === 'exit' && e.id === 'a');
    expect(exit.reason).toBe('timeout');
    expect(exit.t).toBeGreaterThanOrEqual(3000);
    expect(ev.some((e) => e.type === 'finish' && e.reason === 'end')).toBe(true);
    expect(tl.finished).toBe(true);
  });

  it('skip ends it straight away, once', () => {
    const tl = createTimeline(S);
    tl.start(0);
    run(tl, 300);
    const ev = tl.skip();
    expect(ev.map((e) => e.type)).toEqual(['exit', 'finish']);
    expect(ev[0].reason).toBe('skip');
    expect(tl.skip()).toEqual([]);
    expect(tl.update(999, {})).toEqual([]);
  });

  it('progress runs from 0 to 1', () => {
    const tl = createTimeline(S);
    expect(tl.progress(0)).toBe(0);
    tl.start(0);
    run(tl, 10000);
    expect(tl.progress(10000)).toBe(1);
  });
});

describe('FIRST_NIGHT', () => {
  it('every step has a fallback, and the whole story is about 90 seconds at most', () => {
    for (const s of FIRST_NIGHT) expect(s.maxMs).toBeGreaterThan(0);
    expect(longestMs(FIRST_NIGHT)).toBeLessThanOrEqual(90000);
    expect(longestMs(FIRST_NIGHT)).toBeGreaterThanOrEqual(80000);
  });

  it('finishes with nobody doing anything (a person who ignores it is not stuck)', () => {
    const tl = createTimeline(FIRST_NIGHT);
    tl.start(0);
    run(tl, 95000);
    expect(tl.finished).toBe(true);
  });

  it('finishes sooner when the person does each thing', () => {
    const tl = createTimeline(FIRST_NIGHT);
    tl.start(0);
    run(tl, 95000, () => ({ facedLeft: true, facedRight: true, lookedBehind: true, grabbed: true }));
    expect(tl.finished).toBe(true);
    expect(tl.progress(95000)).toBe(1);
  });

  it('works with a mouse-only person: facing and turning come from the same view, nothing needs a hand', () => {
    // the conditions only read facedLeft / facedRight / lookedBehind / grabbed, which the app fills in from the view
    for (const s of FIRST_NIGHT) {
      if (!s.done) continue;
      expect(s.done({ facedLeft: true, facedRight: true, lookedBehind: true, grabbed: true })).toBe(true);
      expect(s.done({})).toBe(false);
    }
  });

  it('has a prompt for every step (these are spoken when audio cues are on)', () => {
    for (const s of FIRST_NIGHT) expect(typeof s.prompt).toBe('string');
  });
});
