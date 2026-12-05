import { describe, it, expect } from 'vitest';
import { directionWord, placeText, listenChip, controlChip, speakersNeed, followUps } from '../src/ui/links.js';
import { ICONS } from '../src/ui/icons.js';

describe('directionWord / placeText', () => {
  it('names the direction in plain words', () => {
    expect(directionWord(0)).toBe('Front');
    expect(directionWord(-40)).toBe('Front-left');
    expect(directionWord(40)).toBe('Front-right');
    expect(directionWord(-90)).toBe('Left');
    expect(directionWord(90)).toBe('Right');
    expect(directionWord(140)).toBe('Back-right');
    expect(directionWord(-180)).toBe('Behind you');
  });
  it('adds distance and a height word only when clearly high or low', () => {
    expect(placeText({ az: -40, el: 0, dist: 1.234 })).toBe('Front-left · 1.2 m');
    expect(placeText({ az: 0, el: 30, dist: 2 })).toBe('Front, high · 2.0 m');
    expect(placeText({ az: 0, el: -20, dist: 2 })).toBe('Front, low · 2.0 m');
    expect(placeText(null)).toBe('');
  });
});

describe('status chips', () => {
  it('shows what is on in plain words', () => {
    expect(listenChip({ spatialMode: 'hrtf', outputMode: 'orbs' }).label).toBe('3D sound');
    expect(listenChip({ spatialMode: 'hrtf', outputMode: 'speakers' }).label).toContain('club speakers');
    expect(listenChip({ spatialMode: 'stereo', outputMode: 'orbs' }).label).toBe('Stereo');
    expect(controlChip({ inputMode: 'mouse', head: { enabled: false } }).label).toBe('Mouse');
    expect(controlChip({ inputMode: 'camera', head: { enabled: false } }).label).toBe('Hands');
    expect(controlChip({ inputMode: 'camera', head: { enabled: true } }).label).toBe('Head');
  });
  it('uses icons that exist', () => {
    for (const st of [{ spatialMode: 'hrtf', outputMode: 'orbs' }, { spatialMode: 'stereo', outputMode: 'orbs' }]) expect(ICONS[listenChip(st).icon]).toBeTruthy();
    for (const st of [{ inputMode: 'mouse' }, { inputMode: 'camera' }, { head: { enabled: true } }]) expect(ICONS[controlChip(st).icon]).toBeTruthy();
  });
});

describe('club speakers rules', () => {
  it('says what is missing', () => {
    expect(speakersNeed({ spatialMode: 'hrtf', world: 'dj' })).toBeNull();
    expect(speakersNeed({ spatialMode: 'stereo', world: 'dj' })).toEqual(['3D sound']);
    expect(speakersNeed({ spatialMode: 'stereo', world: 'lake' })).toEqual(['3D sound', 'the DJ Space room']);
  });
  it('offers a fix when speakers are chosen without what they need', () => {
    const r = followUps({ outputMode: 'orbs', world: 'lake', head: {} }, { outputMode: 'speakers', world: 'lake', spatialMode: 'hrtf', head: {} });
    expect(r).toHaveLength(1);
    expect(r[0].type).toBe('offer');
    expect(r[0].fix).toEqual({ spatialMode: 'hrtf', world: 'dj' });
  });
  it('goes back to orbs when leaving the club while on its speakers', () => {
    const r = followUps({ outputMode: 'speakers', world: 'dj', head: {} }, { outputMode: 'speakers', world: 'lake', spatialMode: 'hrtf', head: {} });
    expect(r.find((x) => x.type === 'set').patch).toEqual({ outputMode: 'orbs' });
  });
  it('welcomes head control once', () => {
    const on = followUps({ head: { enabled: false } }, { head: { enabled: true } });
    expect(on[0].type).toBe('toast');
    expect(followUps({ head: { enabled: true } }, { head: { enabled: true } })).toEqual([]);
  });
});
