import { CONFIG } from '../config.js';

const MIME_ORDER = [
  'video/mp4;codecs=avc1,mp4a.40.2',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
];

/** First supported MIME type in the preferred order, or null. `isSupported` is MediaRecorder.isTypeSupported. */
export function pickMimeType(isSupported) {
  return MIME_ORDER.find((m) => isSupported(m)) ?? null;
}

const pad = (n) => String(n).padStart(2, '0');

/** spatial-mixer-YYYYMMDD-HHMMSS.mp4 (or .webm) in local time. */
export function buildFilename(date, mime) {
  const d = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
  const t = `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
  return `spatial-mixer-${d}-${t}.${mime?.startsWith('video/mp4') ? 'mp4' : 'webm'}`;
}

/** 0 → "00:00", 83000 → "01:23". */
export function formatElapsed(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
}

/** 'MP4' / 'WebM' / null for the format that would be used in this browser. */
export function formatLabel() {
  if (typeof MediaRecorder === 'undefined') return null;
  const m = pickMimeType((t) => MediaRecorder.isTypeSupported(t));
  return m ? (m.startsWith('video/mp4') ? 'MP4' : 'WebM') : null;
}

/** True when the browser can show the "share this tab" picker. */
export function hasTabCapture() {
  return !!navigator.mediaDevices?.getDisplayMedia;
}

/** Recording works if MediaRecorder exists; without tab capture the stage-only fallback is used. */
export function isRecordingSupported() {
  return typeof MediaRecorder !== 'undefined' && typeof HTMLCanvasElement !== 'undefined' && (hasTabCapture() || 'captureStream' in HTMLCanvasElement.prototype);
}

/**
 * Records the tab's video plus the app's own binaural audio (engine.getRecordStream).
 * onTick(ms, state) fires about once a second; onStop({ filename, blob, reason }) after the file is saved.
 * onWarn() fires at WARN_AT_MINUTES. start() rejects if the picker is cancelled or the recorder fails to start.
 */
export function createRecorder({ engine, onTick = () => {}, onStop = () => {}, onWarn = () => {} }) {
  const R = CONFIG.RECORD;
  let state = 'idle'; // idle | recording
  let rec = null;
  let chunks = [];
  let tap = null;
  let videoStream = null;
  let micStream = null;
  let micNodes = null;
  let timer = null;
  let t0 = 0;
  let warned = false;
  let mime = null;

  function cleanup() {
    clearInterval(timer);
    timer = null;
    videoStream?.getTracks().forEach((t) => t.stop());
    micStream?.getTracks().forEach((t) => t.stop());
    micNodes?.src.disconnect();
    micNodes?.gain.disconnect();
    tap?.release();
    videoStream = micStream = micNodes = tap = rec = null;
    state = 'idle';
  }

  function download(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  async function start({ withMic = false, micGain = 1, videoSource = null } = {}) {
    if (state !== 'idle') return;
    mime = pickMimeType((t) => MediaRecorder.isTypeSupported(t));
    state = 'starting';
    try {
      // `videoSource` is a function returning a ready MediaStream (the stage-only fallback); otherwise ask for the tab.
      videoStream = videoSource
        ? videoSource()
        : await navigator.mediaDevices.getDisplayMedia({
            video: { cursor: 'always', frameRate: R.FPS },
            audio: false,
            preferCurrentTab: true,
            selfBrowserSurface: 'include',
          });
      tap = engine.getRecordStream();
      if (withMic) {
        micStream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, channelCount: 1 },
        });
        // Mic goes only into the recording tap, never to the speakers.
        const src = new MediaStreamAudioSourceNode(tap.ctx, { mediaStream: micStream });
        const gain = new GainNode(tap.ctx, { gain: micGain });
        src.connect(gain).connect(engine.recordDest);
        micNodes = { src, gain };
      }
      const combined = new MediaStream([...videoStream.getVideoTracks(), ...tap.stream.getAudioTracks()]);
      rec = new MediaRecorder(combined, {
        ...(mime ? { mimeType: mime } : {}),
        audioBitsPerSecond: R.AUDIO_BPS,
        videoBitsPerSecond: R.VIDEO_BPS,
      });
    } catch (err) {
      cleanup();
      throw err;
    }
    chunks = [];
    warned = false;
    rec.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
    rec.onstop = () => {
      const type = rec?.mimeType || mime || 'video/webm';
      const blob = new Blob(chunks, { type });
      const filename = buildFilename(new Date(), type);
      const reason = stopReason;
      chunks = [];
      cleanup();
      if (reason === 'cancel') {
        onStop({ filename: null, blob: null, reason });
        return;
      }
      download(blob, filename);
      onStop({ filename, blob, reason });
    };
    rec.onerror = () => stop('error');
    // Sharing ended from the browser's own bar: still save.
    videoStream.getVideoTracks()[0].onended = () => stop('ended');
    stopReason = 'user';
    rec.start(R.CHUNK_MS);
    state = 'recording';
    t0 = performance.now();
    timer = setInterval(() => {
      const ms = performance.now() - t0;
      if (!warned && ms >= R.WARN_AT_MINUTES * 60000) { warned = true; onWarn(); }
      if (ms >= R.MAX_MINUTES * 60000) stop('limit');
      onTick(ms, state);
    }, 250);
    onTick(0, state);
  }

  let stopReason = 'user';
  function stop(reason = 'user') {
    if (state !== 'recording' || !rec || rec.state === 'inactive') return;
    stopReason = reason;
    rec.stop();
  }

  /** Stops and throws the footage away (used when the countdown is cancelled). */
  const cancel = () => stop('cancel');

  function setMicGain(v) {
    micNodes?.gain.gain.setTargetAtTime(v, tap.ctx.currentTime, 0.05);
  }

  return { start, stop, cancel, setMicGain, get state() { return state; } };
}
