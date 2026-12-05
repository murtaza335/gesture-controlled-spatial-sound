import { describe, it, expect, vi } from 'vitest';
import { isLiveCaptureSupported, buildCaptureConstraints, describeCaptureError, startLiveCapture, tabSilenced, liveEchoRisks } from '../src/audio/liveCapture.js';

function fakeTrack(settings) {
  const listeners = {};
  return {
    stopped: false,
    ...(settings ? { getSettings: () => settings } : {}),

    stop() { this.stopped = true; },
    addEventListener(type, cb) { listeners[type] = cb; },
    emit(type) { listeners[type]?.(); },
  };
}
function fakeNav({ audio = 1, video = 1, reject = null } = {}) {
  const a = Array.from({ length: audio }, fakeTrack);
  const v = Array.from({ length: video }, fakeTrack);
  const calls = [];
  const nav = {
    mediaDevices: {
      getDisplayMedia: async (c) => {
        calls.push(c);
        if (reject) throw reject;
        return { getAudioTracks: () => a, getVideoTracks: () => v, getTracks: () => [...a, ...v] };
      },
    },
  };
  return { nav, a, v, calls };
}
class FakeStream { constructor(tracks) { this.tracks = tracks; } }

describe('isLiveCaptureSupported', () => {
  it('is true when getDisplayMedia exists', () => {
    expect(isLiveCaptureSupported({ mediaDevices: { getDisplayMedia() {} } })).toBe(true);
  });
  it('is false without it, without mediaDevices, or without a navigator', () => {
    expect(isLiveCaptureSupported({ mediaDevices: {} })).toBe(false);
    expect(isLiveCaptureSupported({})).toBe(false);
    expect(isLiveCaptureSupported(null)).toBe(false);
  });
});

describe('buildCaptureConstraints', () => {
  it('keeps the music untouched and asks for tiny video', () => {
    const c = buildCaptureConstraints();
    expect(c.audio.echoCancellation).toBe(false);
    expect(c.audio.noiseSuppression).toBe(false);
    expect(c.audio.autoGainControl).toBe(false);
    expect(c.video.frameRate).toBe(1);
  });
  it('never offers the mixer\'s own tab', () => {
    expect(buildCaptureConstraints().selfBrowserSurface).toBe('exclude');
  });
  it('silences the tab only when asked', () => {
    expect(buildCaptureConstraints().audio.suppressLocalAudioPlayback).toBe(false);
    expect(buildCaptureConstraints({ silenceTab: true }).audio.suppressLocalAudioPlayback).toBe(true);
  });
});

describe('describeCaptureError', () => {
  it('says nothing when the user just closed the picker', () => {
    expect(describeCaptureError({ name: 'NotAllowedError' })).toBeNull();
    expect(describeCaptureError({ name: 'AbortError' })).toBeNull();
  });
  it('tells the user to tick Share tab audio when no sound was shared', () => {
    expect(describeCaptureError({ name: 'NoAudioError' })).toMatch(/Share tab audio/);
  });
  it('has a sentence for the other cases, never an empty one', () => {
    for (const name of ['NotFoundError', 'NotSupportedError', 'TypeError', 'SomethingElse']) {
      expect(describeCaptureError({ name }).length).toBeGreaterThan(10);
    }
    expect(describeCaptureError(undefined).length).toBeGreaterThan(10);
  });
});

describe('startLiveCapture', () => {
  it('asks for the right options and returns the sound without video', async () => {
    const { nav, a, v, calls } = fakeNav();
    const cap = await startLiveCapture({ nav, StreamCtor: FakeStream, silenceTab: true });
    expect(calls[0].audio.suppressLocalAudioPlayback).toBe(true);
    expect(cap.stream.tracks).toEqual(a);
    expect(v.every((t) => t.stopped)).toBe(true);
    expect(a.every((t) => !t.stopped)).toBe(true);
    expect(cap.label).toBe('Live sound');
  });

  it('rejects with NoAudioError and stops everything when no audio was shared', async () => {
    const { nav, v } = fakeNav({ audio: 0 });
    await expect(startLiveCapture({ nav, StreamCtor: FakeStream })).rejects.toMatchObject({ name: 'NoAudioError' });
    expect(v.every((t) => t.stopped)).toBe(true);
  });

  it('passes the browser\'s own error through', async () => {
    const { nav } = fakeNav({ reject: Object.assign(new Error('x'), { name: 'NotAllowedError' }) });
    await expect(startLiveCapture({ nav, StreamCtor: FakeStream })).rejects.toMatchObject({ name: 'NotAllowedError' });
  });

  it('rejects clearly when the browser cannot share', async () => {
    await expect(startLiveCapture({ nav: {}, StreamCtor: FakeStream })).rejects.toMatchObject({ name: 'NotSupportedError' });
  });

  it('calls onEnded when the user clicks Stop sharing', async () => {
    const { nav, a } = fakeNav();
    const cap = await startLiveCapture({ nav, StreamCtor: FakeStream });
    const cb = vi.fn();
    cap.onEnded(cb);
    a[0].emit('ended');
    a[0].emit('ended');
    expect(cb).toHaveBeenCalledTimes(1);
  });

  it('stop() stops the audio and does not report it as the user stopping', async () => {
    const { nav, a } = fakeNav();
    const cap = await startLiveCapture({ nav, StreamCtor: FakeStream });
    const cb = vi.fn();
    cap.onEnded(cb);
    cap.stop();
    a[0].emit('ended');
    expect(a.every((t) => t.stopped)).toBe(true);
    expect(cb).not.toHaveBeenCalled();
  });
});

describe('tabSilenced', () => {
  it('reads what the browser applied, and says unknown when it does not say', () => {
    expect(tabSilenced({ suppressLocalAudioPlayback: true })).toBe(true);
    expect(tabSilenced({ suppressLocalAudioPlayback: false })).toBe(false);
    expect(tabSilenced({})).toBeNull();
    expect(tabSilenced(undefined)).toBeNull();
  });

  it('startLiveCapture reports it from the audio track', async () => {
    const { nav, a } = fakeNav();
    a[0].getSettings = () => ({ suppressLocalAudioPlayback: false, sampleRate: 48000 });
    const cap = await startLiveCapture({ nav, StreamCtor: FakeStream, silenceTab: true });
    expect(cap.silenced).toBe(false);
    expect(cap.settings.sampleRate).toBe(48000);
  });

  it('startLiveCapture says unknown when the track has no settings', async () => {
    const { nav } = fakeNav();
    const cap = await startLiveCapture({ nav, StreamCtor: FakeStream });
    expect(cap.silenced).toBeNull();
  });
});

describe('liveEchoRisks', () => {
  const clean = { live: true, hear: true, tabSilenced: true, liveSources: 1, maxOutGate: 1, maxWet: 0, roomAmount: 0, mixerEcho: 0 };

  it('finds nothing in the default hear-it-here path, or when nothing is live', () => {
    expect(liveEchoRisks(clean)).toEqual([]);
    expect(liveEchoRisks({ ...clean, live: false })).toEqual([]);
    expect(liveEchoRisks(null)).toEqual([]);
  });

  it('names a tab the browser did not silence as two copies', () => {
    expect(liveEchoRisks({ ...clean, tabSilenced: false })[0]).toMatch(/did not silence/);
    expect(liveEchoRisks({ ...clean, tabSilenced: null })[0]).toMatch(/does not say/);
  });

  it('a tab that keeps playing is fine in Just visualize, as long as the studio is silent', () => {
    expect(liveEchoRisks({ ...clean, hear: false, tabSilenced: false, maxOutGate: 0 })).toEqual([]);
    expect(liveEchoRisks({ ...clean, hear: false, tabSilenced: false, maxOutGate: 1 })[0]).toMatch(/still playing/);
  });

  it('names doubled live sounds, reverb, room ambience and the mixer echo', () => {
    const r = liveEchoRisks({ ...clean, liveSources: 2, maxWet: 0.15, roomAmount: 0.6, mixerEcho: 0.3 });
    expect(r.join(' ')).toMatch(/2 live sounds/);
    expect(r.join(' ')).toMatch(/Reverb .* 15%/);
    expect(r.join(' ')).toMatch(/Room ambience is on \(60%\)/);
    expect(r.join(' ')).toMatch(/Echo is on \(30%\)/);
  });
});
