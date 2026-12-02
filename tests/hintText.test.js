import { describe, it, expect } from 'vitest';
import { hintFor } from '../src/ui/hintText.js';

const base = { mode: 'mouse', adjusting: null, grabbed: null, hasCursor: true, hover: null };

describe('hintFor', () => {
  it('prioritises adjusting, then grabbing, then no cursor, then hover', () => {
    expect(hintFor({ ...base, adjusting: 'Bass', grabbed: 'Drums', hover: 'Pad' }).text).toContain('Changing Bass');
    expect(hintFor({ ...base, grabbed: 'Drums', hover: 'Pad' }).text).toContain('Moving Drums');
    expect(hintFor({ ...base, hasCursor: false, hover: 'Pad' }).text).toContain('Move the mouse');
    expect(hintFor({ ...base, hover: 'Pad' }).text).toContain('Pad');
  });
  it('never tells a mouse user to pinch or use hands', () => {
    const cases = [{}, { adjusting: 'Bass' }, { grabbed: 'Drums' }, { hasCursor: false }, { hover: 'Pad' }];
    for (const c of cases) expect(hintFor({ ...base, ...c }).text).not.toMatch(/pinch|hand/i);
  });
  it('never tells a hands user to drag or press', () => {
    const cases = [{}, { adjusting: 'Bass' }, { grabbed: 'Drums' }, { hasCursor: false }, { hover: 'Pad' }];
    for (const c of cases) expect(hintFor({ ...base, mode: 'camera', ...c }).text).not.toMatch(/drag|press|mouse/i);
  });
  it('is active only while acting or hovering a sound', () => {
    expect(hintFor(base).active).toBe(false);
    expect(hintFor({ ...base, hover: 'Pad' }).active).toBe(true);
    expect(hintFor({ ...base, grabbed: 'Pad' }).active).toBe(true);
  });
});
