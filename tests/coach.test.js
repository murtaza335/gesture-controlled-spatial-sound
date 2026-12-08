import { describe, it, expect } from 'vitest';
import { pickHint, createCoach, COACH_RULES } from '../src/ui/coach.js';
import { TIPS } from '../src/ui/tips.js';

const S = 1000;
const facts = (o = {}) => ({
  now: 30 * S, startedAt: 0, quiet: false, busy: false,
  audioWaiting: false, playing: true, moves: 0, lastMoveAt: 0,
  missesRecent: 0, spatialMode: 'hrtf', inputMode: 'mouse', view: 'stage',
  toolsOpened: false, ownMusic: false, seen: () => false,
  ...o,
});

describe('pickHint', () => {
  it('every hint has its words in TIPS', () => {
    for (const [id] of COACH_RULES) expect(TIPS[id]?.kind).toBe('hint');
  });
  it('says nothing while something else has the attention, or mid-grab', () => {
    expect(pickHint(facts({ quiet: true }))).toBeNull();
    expect(pickHint(facts({ busy: true }))).toBeNull();
  });
  it('sound held back by the browser comes first', () => {
    expect(pickHint(facts({ audioWaiting: true, playing: false }))).toBe('audioWaiting');
  });
  it('paused music, but only before the first move (not after a deliberate pause)', () => {
    expect(pickHint(facts({ playing: false }))).toBe('paused');
    expect(pickHint(facts({ playing: false, moves: 3, lastMoveAt: 29 * S, seen: (id) => id === 'headphones' }))).toBeNull();
  });
  it('nothing moved after a while: how to move a sound', () => {
    expect(pickHint(facts({ now: 10 * S }))).toBeNull();
    expect(pickHint(facts())).toBe('firstMove');
  });
  it('three presses that missed: grab the ball itself (mouse only)', () => {
    expect(pickHint(facts({ now: 8 * S, missesRecent: 3 }))).toBe('missedBall');
    expect(pickHint(facts({ now: 8 * S, missesRecent: 3, inputMode: 'camera' }))).toBeNull();
  });
  it('after the first move: headphones (3D mode only)', () => {
    expect(pickHint(facts({ moves: 1, lastMoveAt: 25 * S }))).toBe('headphones');
    expect(pickHint(facts({ moves: 1, lastMoveAt: 25 * S, spatialMode: 'stereo' }))).toBeNull();
  });
  it('later: tools, then your own music', () => {
    const seen = (id) => id === 'headphones';
    expect(pickHint(facts({ now: 100 * S, moves: 2, seen }))).toBe('shape');
    expect(pickHint(facts({ now: 100 * S, moves: 2, seen, toolsOpened: true }))).toBeNull();
    expect(pickHint(facts({ now: 300 * S, moves: 2, seen, toolsOpened: true }))).toBe('ownMusic');
    expect(pickHint(facts({ now: 300 * S, moves: 2, seen, toolsOpened: true, ownMusic: true }))).toBeNull();
  });
  it('never offers a hint that was already shown', () => {
    expect(pickHint(facts({ seen: (id) => id === 'firstMove' }))).toBeNull();
  });
});

describe('createCoach pacing', () => {
  it('nothing in the first seconds, then at most one hint per gap', () => {
    const c = createCoach({ gapMs: 25 * S, graceMs: 5 * S });
    expect(c.update(facts({ now: 2 * S, audioWaiting: true }))).toBeNull();
    expect(c.update(facts({ now: 7 * S, audioWaiting: true }))).toBe('audioWaiting');
    expect(c.update(facts({ now: 20 * S, playing: false, seen: (id) => id === 'audioWaiting' }))).toBeNull(); // too soon
    expect(c.update(facts({ now: 33 * S, playing: false, seen: (id) => id === 'audioWaiting' }))).toBe('paused');
  });
});
