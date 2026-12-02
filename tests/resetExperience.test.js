import { describe, it, expect } from 'vitest';
import { resetExperience } from '../src/state/resetExperience.js';
import { rangeFor } from '../src/mapping/placement.js';
import { CONFIG } from '../src/config.js';

function fakeActions() {
  const calls = [];
  const rec = (name) => (...a) => calls.push([name, ...a]);
  return {
    calls,
    setImmersive: rec('setImmersive'),
    setInside: rec('setInside'),
    setWorld: rec('setWorld'),
    setRoom: rec('setRoom'),
    setOutput: rec('setOutput'),
    setTrack: rec('setTrack'),
  };
}

describe('resetExperience', () => {
  it('undoes immersive, inside, world and room, and reloads the track', () => {
    const actions = fakeActions();
    resetExperience({ state: { immersive: true, head: { inside: true }, world: 'lake', room: 0.6, outputMode: 'speakers', trackIndex: 2 }, actions });
    expect(actions.calls).toEqual([
      ['setImmersive', false],
      ['setInside', false],
      ['setWorld', 'dj'],
      ['setRoom', 0],
      ['setOutput', 'orbs'],
      ['setTrack', 2],
    ]);
  });

  it('only reloads the track when already plain', () => {
    const actions = fakeActions();
    resetExperience({ state: { immersive: false, head: { inside: false }, world: 'dj', room: 0, trackIndex: 0 }, actions });
    expect(actions.calls).toEqual([['setTrack', 0]]);
  });

  it('a study run keeps the ±90° range even if inside', () => {
    const r = rangeFor({ inside: true, study: true }, CONFIG.MAP);
    expect([r.azMin, r.azMax]).toEqual([-90, 90]);
  });
});
