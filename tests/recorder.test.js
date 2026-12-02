import { describe, it, expect } from 'vitest';
import { pickMimeType, buildFilename, formatElapsed } from '../src/record/recorder.js';

describe('pickMimeType', () => {
  it('prefers mp4 when supported', () => {
    expect(pickMimeType(() => true)).toBe('video/mp4;codecs=avc1,mp4a.40.2');
  });
  it('falls back through webm options in order', () => {
    expect(pickMimeType((m) => m.startsWith('video/webm'))).toBe('video/webm;codecs=vp9,opus');
    expect(pickMimeType((m) => m === 'video/webm;codecs=vp8,opus' || m === 'video/webm')).toBe('video/webm;codecs=vp8,opus');
    expect(pickMimeType((m) => m === 'video/webm')).toBe('video/webm');
  });
  it('returns null when nothing is supported', () => {
    expect(pickMimeType(() => false)).toBeNull();
  });
});

describe('buildFilename', () => {
  const d = new Date(2026, 11, 3, 9, 5, 7);
  it('uses mp4 or webm by mime', () => {
    expect(buildFilename(d, 'video/mp4;codecs=avc1')).toBe('spatial-mixer-20261203-090507.mp4');
    expect(buildFilename(d, 'video/webm;codecs=vp9,opus')).toBe('spatial-mixer-20261203-090507.webm');
    expect(buildFilename(d, null)).toBe('spatial-mixer-20261203-090507.webm');
  });
});

describe('formatElapsed', () => {
  it('formats mm:ss', () => {
    expect(formatElapsed(0)).toBe('00:00');
    expect(formatElapsed(59999)).toBe('00:59');
    expect(formatElapsed(83000)).toBe('01:23');
    expect(formatElapsed(600000)).toBe('10:00');
    expect(formatElapsed(-5)).toBe('00:00');
  });
});
