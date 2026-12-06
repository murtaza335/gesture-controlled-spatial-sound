import { describe, it, expect } from 'vitest';
import { HELP, filterHelp } from '../src/ui/helpData.js';

const all = (secs) => secs.flatMap((s) => s.items.map((i) => i.q));

describe('help search', () => {
  it('returns everything for an empty query', () => {
    expect(filterHelp(HELP, '')).toBe(HELP);
    expect(filterHelp(HELP, '   ')).toBe(HELP);
  });

  it('finds questions by words in the question', () => {
    expect(all(filterHelp(HELP, 'move a sound'))).toContain('How do I move a sound?');
  });

  it('finds by keywords and answers, case-insensitively', () => {
    expect(all(filterHelp(HELP, 'SPOTIFY'))).toContain('How do I play Spotify or YouTube here?');
    expect(all(filterHelp(HELP, 'lag'))).toContain('How do I make it run smoother?');
  });

  it('requires every word and drops empty sections', () => {
    const r = filterHelp(HELP, 'spotify banana');
    expect(r).toEqual([]);
    const live = filterHelp(HELP, 'live');
    expect(live.every((s) => s.items.length > 0)).toBe(true);
  });

  it('has an answer for every question', () => {
    for (const s of HELP) for (const i of s.items) expect(i.a.length).toBeGreaterThan(3);
  });
});
