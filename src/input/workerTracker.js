// Hand and head tracking through one Web Worker (PERF_PLAN.md P4), with the same interfaces as today's trackers:
//   createHandTracker(videoEl) → { stats, getFrame(now), close() }        (handTracker.js)
//   createHeadTracker(videoEl) → { stats, getSample(now), close() }       (headTracker.js)
// Drawing no longer waits for detection. If the worker can't start (no Worker / createImageBitmap / OffscreenCanvas,
// an error, or no "ready" within CONFIG.PERF.WORKER_READY_MS), the in-page trackers run unchanged. A worker that fails
// later hands over to them too.
//
// OFF by default (CONFIG.PERF.TRACK_IN_WORKER): measured on an Intel iGPU laptop with a real hand and the 3D view on,
// the worker kept drawing at 60 fps but tracked the hand at ~8 Hz with 60–90 ms per detection, against 15 Hz (every
// camera frame) and ~30 ms in the page. Hands lagging behind is worse than the 3D skipping a refresh per camera frame.
// ?worker=1 turns it on for a page load, ?worker=0 off.
import { CONFIG } from '../config.js';
import { createHandFrameBuilder } from './handFrame.js';
import { matrixToPose } from '../mapping/headPose.js';
import { createInFlight, wanted, nextTs, createSampleSlot, createRateMeter } from './framePump.js';
import TrackingWorker from './tracking.worker.js?worker';

const BASE = import.meta.env.BASE_URL;
const abs = (path) => new URL(`${BASE}${path}`, location.href).href;

function workerAllowed() {
  if (typeof Worker === 'undefined' || typeof createImageBitmap === 'undefined' || typeof OffscreenCanvas === 'undefined') return false;
  let q = null;
  try {
    q = new URLSearchParams(location.search).get('worker');
  } catch {}
  if (q === '0') return false;
  if (q === '1') return true;
  return !!CONFIG.PERF.TRACK_IN_WORKER;
}

// ---------- the shared worker ("hub"): one per video element, alive while a tracker uses it ----------
let hub = null;

function createHub(videoEl) {
  const worker = new TrackingWorker();
  worker.postMessage({ type: 'init', wasmBase: abs('mediapipe/wasm') });
  const inFlight = createInFlight();
  const clients = new Set(); // { kind, lastPoll, onResult(msg), onDead(err) }
  const waiters = { hand: [], face: [] };
  let lastTs = 0;
  let dead = null;
  let rvfc = 0;
  let lastVideoTime = -1;

  const die = (err) => {
    if (dead) return;
    dead = err instanceof Error ? err : new Error(String(err));
    console.warn('[tracking] worker failed; using in-page tracking', dead);
    for (const kind of ['hand', 'face']) for (const w of waiters[kind].splice(0)) w.reject(dead);
    for (const c of [...clients]) c.onDead(dead);
    stop();
  };

  worker.onmessage = (e) => {
    const msg = e.data;
    if (msg.type === 'loaded') {
      for (const w of waiters[msg.kind].splice(0)) w.resolve(msg.delegate);
    } else if (msg.type === 'loadError') {
      const err = new Error(msg.message);
      for (const w of waiters[msg.kind].splice(0)) w.reject(err);
    } else if (msg.type === 'result' || msg.type === 'frameError') {
      inFlight.done();
      if (msg.type === 'frameError') return console.warn('[tracking] frame failed', msg.message);
      for (const c of clients) c.onResult(msg);
    }
  };
  worker.onerror = (e) => { e.preventDefault?.(); die(e.message || 'worker error'); };
  worker.onmessageerror = () => die('worker message error');

  /** Sends the current video frame if someone wants results and nothing is in flight; otherwise drops it. */
  function pump() {
    if (dead || videoEl.readyState < 2) return;
    const now = performance.now();
    let hand = false;
    let face = false;
    for (const c of clients) {
      if (!wanted(c.lastPoll, now)) continue;
      if (c.kind === 'hand') hand = true;
      else face = true;
    }
    if (!(hand || face) || !inFlight.trySend(now)) return;
    const ts = nextTs(lastTs, now);
    lastTs = ts;
    createImageBitmap(videoEl).then(
      (bitmap) => {
        if (dead) return bitmap.close();
        worker.postMessage({ type: 'frame', bitmap, ts, hand, face }, [bitmap]);
      },
      () => inFlight.done(), // no frame yet (e.g. the stream is switching): try the next one
    );
  }

  // new camera frames: requestVideoFrameCallback where available, else a check from each poll (the main loop)
  const hasRvfc = typeof videoEl.requestVideoFrameCallback === 'function';
  const onVideoFrame = () => {
    rvfc = videoEl.requestVideoFrameCallback(onVideoFrame);
    pump();
  };
  if (hasRvfc) rvfc = videoEl.requestVideoFrameCallback(onVideoFrame);

  function stop() {
    if (hasRvfc && rvfc) videoEl.cancelVideoFrameCallback(rvfc);
    rvfc = 0;
    worker.terminate();
    if (hub?.videoEl === videoEl && hub.api === api) hub = null;
  }

  const api = {
    videoEl,
    get dead() { return dead; },
    /** Loads a model in the worker; resolves with its delegate ('GPU' | 'CPU'). */
    load(kind, model) {
      if (dead) return Promise.reject(dead);
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`tracking worker not ready after ${CONFIG.PERF.WORKER_READY_MS} ms`)), CONFIG.PERF.WORKER_READY_MS);
        waiters[kind].push({
          resolve: (d) => { clearTimeout(timer); resolve(d); },
          reject: (err) => { clearTimeout(timer); reject(err); },
        });
        worker.postMessage({ type: 'load', kind, model });
      });
    },
    add(client) { clients.add(client); },
    remove(client) {
      clients.delete(client);
      if (![...clients].some((c) => c.kind === client.kind)) worker.postMessage({ type: 'unload', kind: client.kind });
      if (!clients.size) stop(); // nobody left: no worker keeps running
    },
    /** Called on every poll: without requestVideoFrameCallback, this is where new frames are noticed. */
    poll() {
      if (hasRvfc || dead) return;
      if (videoEl.currentTime !== lastVideoTime) {
        lastVideoTime = videoEl.currentTime;
        pump();
      }
    },
    fail: die,
  };
  return api;
}

function getHub(videoEl) {
  if (!hub || hub.videoEl !== videoEl || hub.api.dead) hub = { videoEl, api: createHub(videoEl) };
  return hub.api;
}

/**
 * Starts a tracker of `kind` in the worker. Resolves with the hub once the model is ready; on failure the
 * worker is shut down (if nobody else uses it) and the error is thrown, so the caller can fall back.
 */
async function startInWorker(kind, model, videoEl, client) {
  const h = getHub(videoEl);
  h.add(client);
  try {
    client.delegate = await h.load(kind, abs(model));
    return h;
  } catch (err) {
    h.remove(client);
    if (!h.dead) h.fail(err); // the worker is not trustworthy: don't keep it for the other tracker either
    throw err;
  }
}

/** Wraps an in-page tracker so the debug panel shows where tracking runs. */
function markMain(tracker) {
  if (tracker?.stats && !String(tracker.stats.delegate).includes('(')) tracker.stats.delegate = `${tracker.stats.delegate} (main)`;
  return tracker;
}

// ---------- hand ----------
async function mainHand(videoEl) {
  const m = await import('./handTracker.js');
  return markMain(await m.createHandTracker(videoEl));
}

/** Same interface as handTracker.js createHandTracker. */
export async function createHandTracker(videoEl) {
  if (!workerAllowed()) return mainHand(videoEl);

  const builder = createHandFrameBuilder(CONFIG);
  const rate = createRateMeter();
  const stats = { delegate: 'n/a', trackMs: 0, trackFps: 0 };
  let frame = { t: 0, left: null, right: null, source: 'camera' };
  let fallback = null; // an in-page tracker, after the worker failed mid-session
  let falling = null;
  let closed = false;
  let h = null;

  const client = {
    kind: 'hand',
    lastPoll: performance.now(),
    delegate: null,
    onResult(msg) {
      if (!msg.hand) return;
      frame = builder.build(msg.hand, msg.ts);
      stats.trackMs = msg.handMs;
      stats.trackFps = rate.tick(performance.now());
    },
    onDead() {
      if (closed || falling) return;
      falling = mainHand(videoEl).then(
        (t) => {
          if (closed) return t.close();
          fallback = t;
          Object.assign(stats, t.stats);
        },
        (err) => console.warn('[tracking] in-page hand tracking failed too', err),
      );
    },
  };

  try {
    h = await startInWorker('hand', 'models/hand_landmarker.task', videoEl, client);
  } catch (err) {
    console.warn('[tracking] hand tracking worker unavailable; using in-page tracking', err);
    return mainHand(videoEl);
  }
  stats.delegate = `${client.delegate} (worker)`;

  return {
    stats,
    /** The latest frame built from the worker's newest result (detection never runs here). */
    getFrame(now) {
      if (fallback) {
        const f = fallback.getFrame(now);
        Object.assign(stats, fallback.stats);
        return f;
      }
      client.lastPoll = now;
      h.poll();
      return frame;
    },
    close() {
      closed = true;
      fallback?.close();
      fallback = null;
      if (!h.dead) h.remove(client);
    },
  };
}

// ---------- head (face) ----------
async function mainHead(videoEl) {
  const m = await import('./headTracker.js');
  return markMain(await m.createHeadTracker(videoEl));
}

/** Same interface as headTracker.js createHeadTracker. */
export async function createHeadTracker(videoEl) {
  if (!workerAllowed()) return mainHead(videoEl);

  const slot = createSampleSlot();
  const rate = createRateMeter();
  const stats = { delegate: 'n/a', trackMs: 0, trackFps: 0, raw: null, found: false };
  let fallback = null;
  let falling = null;
  let closed = false;
  let h = null;

  const client = {
    kind: 'face',
    lastPoll: performance.now(),
    delegate: null,
    onResult(msg) {
      if (!msg.face) return;
      stats.trackMs = msg.faceMs;
      stats.trackFps = rate.tick(performance.now());
      const pose = msg.face.matrix ? matrixToPose(msg.face.matrix) : null;
      stats.found = !!pose;
      if (pose) stats.raw = pose;
      slot.put(pose);
    },
    onDead() {
      if (closed || falling) return;
      falling = mainHead(videoEl).then(
        (t) => {
          if (closed) return t.close();
          fallback = t;
          Object.assign(stats, t.stats);
        },
        (err) => console.warn('[tracking] in-page head tracking failed too', err),
      );
    },
  };

  try {
    h = await startInWorker('face', CONFIG.HEAD.MODEL, videoEl, client);
  } catch (err) {
    console.warn('[tracking] head tracking worker unavailable; using in-page tracking', err);
    return mainHead(videoEl);
  }
  stats.delegate = `${client.delegate} (worker)`;

  return {
    stats,
    /** `{ fresh: true, pose }` once per new face result, then `{ fresh: false, pose: null }` until the next one. */
    getSample(now) {
      if (fallback) {
        const s = fallback.getSample(now);
        Object.assign(stats, fallback.stats);
        return s;
      }
      client.lastPoll = now;
      h.poll();
      return slot.take();
    },
    close() {
      closed = true;
      fallback?.close();
      fallback = null;
      if (!h.dead) h.remove(client);
    },
  };
}
