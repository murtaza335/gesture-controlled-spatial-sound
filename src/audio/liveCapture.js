import { CONFIG } from '../config.js';

// Listen to another browser tab (LIVE_AUDIO_PLAN.md, phase 1).
// Pure helpers first (tested in Node), then the one function that talks to the browser.

/** True when the browser can share a tab with audio. Chrome and Edge: yes. Firefox and Safari: no audio. */
export function isLiveCaptureSupported(nav = typeof navigator !== 'undefined' ? navigator : null) {
  return !!nav?.mediaDevices?.getDisplayMedia;
}

/**
 * Options for getDisplayMedia.
 * `silenceTab` true = the shared tab goes quiet for the listener, so the sound is only heard through the mixer ("Hear it here").
 * false = the tab keeps playing as normal and the mixer only watches ("Just visualize").
 * Verified in Chrome 150 on Linux (NOTES.md, "Listen to a tab").
 */
export function buildCaptureConstraints({ silenceTab = false, fps = CONFIG.LIVE.VIDEO_FPS } = {}) {
  return {
    video: { frameRate: fps },
    audio: {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
      suppressLocalAudioPlayback: !!silenceTab,
    },
    selfBrowserSurface: 'exclude', // never offer the mixer's own tab: it would hear itself
    systemAudio: 'exclude',
  };
}

/** A short, plain sentence for each way the capture can fail. `null` means "say nothing" (the user simply cancelled). */
export function describeCaptureError(err) {
  const name = err?.name ?? '';
  if (name === 'NoAudioError') return 'No sound was shared. In the picker, choose the tab and tick "Share tab audio".';
  if (name === 'NotAllowedError' || name === 'AbortError') return null;
  if (name === 'NotFoundError') return 'There is nothing to share. Open the music in another browser tab first.';
  if (name === 'NotSupportedError' || name === 'TypeError') return 'This browser cannot share tab sound. Try Chrome or Edge.';
  return 'Could not listen to the tab. Please try again.';
}

/**
 * Did the browser really silence the shared tab? Reads the audio track's settings after picking.
 * true = Chrome reports it silenced, false = it reports it is NOT silenced, null = it does not say.
 */
export function tabSilenced(settings) {
  const v = settings?.suppressLocalAudioPlayback;
  return typeof v === 'boolean' ? v : null;
}

/**
 * Everything that could make a live tab sound like an echo or a reverb, in plain words (empty = nothing found).
 * `d` comes from engine.liveDiagnostics(). In the studio's own sound path a live tab is clean by default
 * (measured with a click, NOTES.md "Echo hunt"), so each line here names something switched on, or the tab still audible.
 */
export function liveEchoRisks(d) {
  if (!d?.live) return [];
  const out = [];
  if (d.hear && d.tabSilenced === false) out.push('The browser did not silence the shared tab: you hear the tab and the studio together (two copies, a short echo).');
  if (d.hear && d.tabSilenced === null) out.push('The browser does not say whether the tab was silenced. If you hear the song twice, the tab is still playing too.');
  if (d.liveSources > 1) out.push(`${d.liveSources} live sounds are playing the same tab.`);
  if (!d.hear && d.maxOutGate > 0.01) out.push('Just visualize is on but the studio is still playing the tab.');
  if (d.hear && d.maxWet > 0.01) out.push(`Reverb on the live sound is at ${Math.round(d.maxWet * 100)}%.`);
  if (d.hear && d.roomAmount > 0) out.push(`Room ambience is on (${Math.round(d.roomAmount * 100)}%): wall echoes and a room tail.`);
  if (d.hear && d.mixerEcho > 0) out.push(`The mixer Echo is on (${Math.round(d.mixerEcho * 100)}%).`);
  return out;
}

/** Error with a name that describeCaptureError understands. */
function noAudioError() {
  const e = new Error('The shared source has no audio track');
  e.name = 'NoAudioError';
  return e;
}

/**
 * One-click path: listens to a tab using a stream id from the companion extension (no picker).
 * Chrome mutes the captured tab for the listener, so the sound is only heard through the mixer ("Hear it here").
 */
export async function startTabCapture(streamId, { nav = navigator, StreamCtor = globalThis.MediaStream } = {}) {
  const stream = await nav.mediaDevices.getUserMedia({
    audio: { mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: streamId } },
    video: false,
  });
  const audioTracks = stream.getAudioTracks();
  if (!audioTracks.length) throw noAudioError();
  const track = audioTracks[0];
  const endedCbs = [];
  let stopped = false;
  track.addEventListener('ended', () => { if (!stopped) { stopped = true; endedCbs.forEach((cb) => cb()); } });
  return {
    stream: new StreamCtor(audioTracks),
    label: CONFIG.LIVE.TRACK_NAME,
    settings: {},
    silenced: true,
    stop() { stopped = true; audioTracks.forEach((t) => t.stop()); },
    onEnded(cb) { endedCbs.push(cb); },
  };
}

/**
 * Asks the browser for a tab to share and returns the live sound.
 * Rejects with an error you can pass to describeCaptureError.
 * @returns {Promise<{ stream: MediaStream, label: string, stop: () => void, onEnded: (cb: () => void) => void }>}
 */
export async function startLiveCapture({ silenceTab = false, nav = navigator, StreamCtor = globalThis.MediaStream } = {}) {
  if (!isLiveCaptureSupported(nav)) {
    const e = new Error('getDisplayMedia is not available');
    e.name = 'NotSupportedError';
    throw e;
  }
  const full = await nav.mediaDevices.getDisplayMedia(buildCaptureConstraints({ silenceTab }));
  const audioTracks = full.getAudioTracks();
  if (!audioTracks.length) {
    full.getTracks().forEach((t) => t.stop());
    throw noAudioError();
  }
  // The picker insists on video; we only want the sound. The audio keeps running without it.
  full.getVideoTracks().forEach((t) => t.stop());
  const stream = new StreamCtor(audioTracks);
  const track = audioTracks[0];
  const endedCbs = [];
  let stopped = false;
  const fire = () => { if (!stopped) { stopped = true; endedCbs.forEach((cb) => cb()); } };
  track.addEventListener('ended', fire); // the user clicked the browser's "Stop sharing"
  let settings = {};
  try { settings = track.getSettings?.() ?? {}; } catch { /* not available */ }
  return {
    stream,
    label: CONFIG.LIVE.TRACK_NAME,
    settings, // what the browser applied (suppressLocalAudioPlayback, sampleRate, channelCount, latency...)
    silenced: tabSilenced(settings),
    stop() {
      stopped = true;
      audioTracks.forEach((t) => t.stop());
    },
    onEnded(cb) { endedCbs.push(cb); },
  };
}
