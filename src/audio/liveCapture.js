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

/** Error with a name that describeCaptureError understands. */
function noAudioError() {
  const e = new Error('The shared source has no audio track');
  e.name = 'NoAudioError';
  return e;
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
  return {
    stream,
    label: CONFIG.LIVE.TRACK_NAME,
    /**
     * Silence (true) or un-silence (false) the shared tab for the listener while sharing goes on.
     * Resolves true only if the browser reports the new setting. NOT confirmed in a real browser yet (NOTES.md):
     * when it resolves false, ask the user to choose the tab again.
     */
    async setSilenceTab(on) {
      try {
        await track.applyConstraints({ suppressLocalAudioPlayback: !!on });
        return track.getSettings?.().suppressLocalAudioPlayback === !!on;
      } catch {
        return false;
      }
    },
    stop() {
      stopped = true;
      audioTracks.forEach((t) => t.stop());
    },
    onEnded(cb) { endedCbs.push(cb); },
  };
}
