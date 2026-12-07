import { describe, it, expect } from 'vitest';
import { createQualityGovernor, settingsFor, startTierFor, TIERS } from '../src/visuals/qualityGovernor.js';

/** Feeds `ms` frames of `frameMs` at 60 Hz timing starting at `t0`; returns the tiers it changed to and the end time. */
function run(g, frameMs, durationMs, t0 = 0) {
  const changes = [];
  let t = t0;
  for (; t < t0 + durationMs; t += 16) {
    const c = g.update(frameMs, t);
    if (c) changes.push(c);
  }
  return { changes, t };
}

describe('qualityGovernor', () => {
  it('stays on high while frames are fast', () => {
    const g = createQualityGovernor();
    expect(run(g, 10, 60000).changes).toEqual([]);
    expect(g.tier).toBe('high');
  });

  it('steps down after about 2 s of slow frames, not before', () => {
    const g = createQualityGovernor();
    expect(run(g, 40, 1800).changes).toEqual([]);
    const r = run(g, 40, 600, 1800);
    expect(r.changes[0]).toBe('medium');
  });

  it('ignores a single slow frame', () => {
    const g = createQualityGovernor();
    run(g, 10, 5000);
    g.update(200, 5000);
    expect(run(g, 10, 5000, 5016).changes).toEqual([]);
    expect(g.tier).toBe('high');
  });

  it('keeps stepping down while it stays slow, and stops at low', () => {
    const g = createQualityGovernor();
    const r = run(g, 60, 20000);
    expect(r.changes).toEqual(['medium', 'low']);
    expect(g.tier).toBe('low');
  });

  it('steps back up only after 15 s of fast frames', () => {
    const g = createQualityGovernor({ start: 'low' });
    const early = run(g, 8, 14000);
    expect(early.changes).toEqual([]);
    const later = run(g, 8, 3000, early.t);
    expect(later.changes[0]).toBe('medium');
  });

  it('a manual choice overrides it, and auto gives control back', () => {
    const g = createQualityGovernor();
    g.setManual('high');
    expect(run(g, 80, 20000).changes).toEqual([]);
    expect(g.tier).toBe('high');
    g.setManual('low');
    expect(g.tier).toBe('low');
    g.setManual('auto');
    expect(g.manual).toBe(null);
  });

  it('sacrifices in order: particles, then multisampling, then bloom, then pixel ratio', () => {
    const [h, m, l] = TIERS.map(settingsFor);
    expect(m.particles).toBeLessThan(h.particles);
    expect(m.samples).toBeLessThan(h.samples);
    expect(m.bloom).toBe(h.bloom);
    expect(m.pixelRatio).toBe(h.pixelRatio);
    expect(l.bloom).toBe(false);
    expect(l.pixelRatio).toBeLessThan(m.pixelRatio);
  });
});

describe('startTierFor', () => {
  it('starts weak machines at medium', () => {
    expect(startTierFor({ cores: 4, memory: 8 })).toBe('medium');
    expect(startTierFor({ cores: 2 })).toBe('medium');
    expect(startTierFor({ cores: 8, memory: 4 })).toBe('medium');
    expect(startTierFor({ cores: 16, memory: 2 })).toBe('medium');
  });
  it('starts the rest at high', () => {
    expect(startTierFor({ cores: 8, memory: 8 })).toBe('high');
    expect(startTierFor({ cores: 12 })).toBe('high'); // memory unknown (Firefox, Safari)
  });
  it('treats unknown values as unknown, not weak', () => {
    expect(startTierFor({})).toBe('high');
    expect(startTierFor()).toBe('high');
    expect(startTierFor({ cores: undefined, memory: undefined })).toBe('high');
  });
  it('the governor honours the start and can still step up', () => {
    const g = createQualityGovernor({ start: startTierFor({ cores: 4 }) });
    expect(g.tier).toBe('medium');
    const r = run(g, 10, 16000);
    expect(r.changes).toEqual(['high']);
  });
});
