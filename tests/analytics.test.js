import { describe, it, expect } from 'vitest';
import { EVENTS, BANNED_KEYS, sanitize, sanitizeSuper, canTrack, createThrottle, createOnce, createSession, reasonFromError } from '../src/analytics/events.js';

describe('sanitize', () => {
  it('drops unknown events', () => {
    expect(sanitize('not_an_event', { a: 1 })).toBeNull();
  });
  it('keeps only the allowed keys', () => {
    const e = sanitize('world_changed', { from: 'lake', to: 'hall', secret: 'x', stack: 'y' });
    expect(e.props).toEqual({ from: 'lake', to: 'hall' });
  });
  it('caps long strings', () => {
    const e = sanitize('preset_applied', { preset_id: 'x'.repeat(500) }, 64);
    expect(e.props.preset_id).toHaveLength(64);
  });
  it('drops objects, functions and NaN', () => {
    const e = sanitize('track_changed', { track_kind: { a: 1 }, track_index: NaN });
    expect(e.props).toEqual({});
  });
  it('keeps booleans and rounds numbers', () => {
    const e = sanitize('recording_saved', { reason: 'user', seconds: 12.34567, format: 'mp4' });
    expect(e.props.seconds).toBe(12.35);
  });
  it('no catalogue event can carry a banned key', () => {
    for (const [name, keys] of Object.entries(EVENTS)) {
      for (const k of keys) expect(BANNED_KEYS.has(k), `${name}.${k}`).toBe(false);
    }
  });
  it('super properties are allow-listed too', () => {
    expect(sanitizeSuper({ page: 'studio', world: 'lake', email: 'a@b.c' })).toEqual({ page: 'studio', world: 'lake' });
  });
});

describe('canTrack', () => {
  const ok = { key: 'phc_x', dev: false };
  it('is on with a key in production', () => expect(canTrack(ok)).toBe(true));
  it('is off without a key', () => expect(canTrack({ ...ok, key: '' })).toBe(false));
  it('is off in dev unless enabled or debug', () => {
    expect(canTrack({ ...ok, dev: true })).toBe(false);
    expect(canTrack({ ...ok, dev: true, enabledInDev: true })).toBe(true);
    expect(canTrack({ ...ok, dev: true, debug: true })).toBe(true);
  });
  it('respects opt-out, DNT, GPC and study runs', () => {
    expect(canTrack({ ...ok, optedOut: true })).toBe(false);
    expect(canTrack({ ...ok, dnt: true })).toBe(false);
    expect(canTrack({ ...ok, gpc: true })).toBe(false);
    expect(canTrack({ ...ok, studyRunning: true })).toBe(false);
  });
});

describe('throttle and once', () => {
  it('lets one call per key through per window', () => {
    let t = 0;
    const th = createThrottle(2000, () => t);
    expect(th('a')).toBe(true);
    t = 500;
    expect(th('a')).toBe(false);
    expect(th('b')).toBe(true);
    t = 2500;
    expect(th('a')).toBe(true);
  });
  it('once lets a key through a single time', () => {
    const once = createOnce();
    expect(once('x')).toBe(true);
    expect(once('x')).toBe(false);
    expect(once('y')).toBe(true);
  });
});

describe('session', () => {
  it('only counts visible time toward engaged', () => {
    let t = 0;
    const s = createSession({ now: () => t, engagedAfterS: 10 });
    s.start();
    t = 6000;
    s.setVisible(false);
    t = 60000; // hidden for a long time
    expect(s.checkEngaged()).toBe(false);
    s.setVisible(true);
    t = 63000;
    expect(s.checkEngaged()).toBe(false); // 6s + 3s = 9s
    t = 65000;
    expect(s.checkEngaged()).toBe(true); // 11s
    expect(s.checkEngaged()).toBe(false); // only once
  });
  it('reports the first gesture once and counts the rest', () => {
    let t = 1000;
    const s = createSession({ now: () => t });
    expect(s.gesture()).toBeNull(); // not started
    s.start();
    t = 4000;
    expect(s.gesture()).toBe(3000);
    expect(s.gesture()).toBeNull();
    expect(s.summary().gesture_count).toBe(2);
  });
  it('dedupes features and worlds in the summary', () => {
    let t = 0;
    const s = createSession({ now: () => t });
    s.start();
    s.feature('mixer'); s.feature('mixer'); s.feature('spin');
    s.world('lake'); s.world('lake'); s.world('dj');
    s.track(0); s.track(1); s.track(1);
    s.sources(3); s.sources(2);
    t = 5000;
    expect(s.summary()).toEqual({ seconds_active: 5, gesture_count: 0, features_used: ['mixer', 'spin'], worlds_visited: 2, tracks_played: 2, max_sources: 3 });
  });
});

describe('reasonFromError', () => {
  it('maps browser errors to a fixed set', () => {
    expect(reasonFromError({ name: 'NotAllowedError' })).toBe('denied');
    expect(reasonFromError({ name: 'NotFoundError' })).toBe('no_device');
    expect(reasonFromError({ name: 'NotReadableError' })).toBe('in_use');
    expect(reasonFromError({ name: 'AbortError' })).toBe('aborted');
    expect(reasonFromError(new Error('with a private message'))).toBe('other');
    expect(reasonFromError(null)).toBe('other');
  });
});
