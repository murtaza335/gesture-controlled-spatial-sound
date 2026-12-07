// Hand and face tracking off the main thread (PERF_PLAN.md P4). Bundled by Vite as a classic (IIFE) worker in the
// build, because MediaPipe's loader uses importScripts; `npm run dev` serves it as a module worker, where a small
// importScripts stand-in below does the same job.
//
// In:  { type: 'init', wasmBase }
//      { type: 'load', kind: 'hand'|'face', model }        → { type: 'loaded', kind, delegate } | { type: 'loadError', kind, message }
//      { type: 'unload', kind }
//      { type: 'frame', bitmap, ts, hand, face }            → { type: 'result', ts, hand?, face?, handMs, faceMs } | { type: 'frameError', ts, message }
// All URLs are absolute: a worker's base URL is not the page's.
import { FilesetResolver, HandLandmarker, FaceLandmarker } from '@mediapipe/tasks-vision';

if (typeof self.importScripts !== 'function') {
  // module worker (dev server): load the classic wasm loader script synchronously into the global scope
  self.importScripts = (...urls) => {
    for (const url of urls) {
      const xhr = new XMLHttpRequest();
      xhr.open('GET', url, false);
      xhr.send();
      if (xhr.status < 200 || xhr.status >= 300) throw new Error(`importScripts failed: ${url} (${xhr.status})`);
      (0, eval)(`${xhr.responseText}\n//# sourceURL=${url}`);
    }
  };
}

const OPTIONS = {
  hand: {
    runningMode: 'VIDEO',
    numHands: 2,
    minHandDetectionConfidence: 0.5,
    minHandPresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  },
  face: {
    runningMode: 'VIDEO',
    numFaces: 1,
    outputFacialTransformationMatrixes: true,
    outputFaceBlendshapes: false,
    minFaceDetectionConfidence: 0.5,
    minFacePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  },
};

let vision = null;
let wasmBase = '';
const models = { hand: null, face: null };
const loading = { hand: null, face: null };

async function load(kind, model) {
  vision ??= await FilesetResolver.forVisionTasks(wasmBase);
  const Task = kind === 'hand' ? HandLandmarker : FaceLandmarker;
  const opts = (delegate) => ({ baseOptions: { modelAssetPath: model, delegate }, ...OPTIONS[kind] });
  try {
    return { lm: await Task.createFromOptions(vision, opts('GPU')), delegate: 'GPU' };
  } catch (err) {
    console.warn(`[tracking worker] ${kind} GPU delegate failed, using CPU`, err);
    return { lm: await Task.createFromOptions(vision, opts('CPU')), delegate: 'CPU' };
  }
}

/** Only what the main thread's frame builder reads, as plain arrays. */
function handOut(r) {
  return {
    landmarks: (r?.landmarks ?? []).map((hand) => hand.map((p) => ({ x: p.x, y: p.y, z: p.z }))),
    handedness: (r?.handedness ?? r?.handednesses ?? []).map((cats) => cats.slice(0, 1).map((c) => ({ categoryName: c.categoryName, score: c.score }))),
  };
}

self.onmessage = async (e) => {
  const msg = e.data;
  if (msg.type === 'init') {
    wasmBase = msg.wasmBase;
  } else if (msg.type === 'load') {
    const { kind } = msg;
    if (models[kind]) return self.postMessage({ type: 'loaded', kind, delegate: models[kind].delegate });
    try {
      loading[kind] ??= load(kind, msg.model);
      models[kind] = await loading[kind];
      self.postMessage({ type: 'loaded', kind, delegate: models[kind].delegate });
    } catch (err) {
      self.postMessage({ type: 'loadError', kind, message: String(err?.message ?? err) });
    } finally {
      loading[kind] = null;
    }
  } else if (msg.type === 'unload') {
    models[msg.kind]?.lm.close();
    models[msg.kind] = null;
  } else if (msg.type === 'frame') {
    const { bitmap, ts } = msg;
    const out = { type: 'result', ts, handMs: 0, faceMs: 0 };
    const transfer = [];
    try {
      if (msg.hand && models.hand) {
        const t0 = performance.now();
        out.hand = handOut(models.hand.lm.detectForVideo(bitmap, ts));
        out.handMs = performance.now() - t0;
      }
      if (msg.face && models.face) {
        const t0 = performance.now();
        const m = models.face.lm.detectForVideo(bitmap, ts)?.facialTransformationMatrixes?.[0];
        out.faceMs = performance.now() - t0;
        const matrix = m?.data && m.data.length >= 16 ? Float32Array.from(m.data) : null;
        out.face = { matrix };
        if (matrix) transfer.push(matrix.buffer);
      }
      self.postMessage(out, transfer);
    } catch (err) {
      self.postMessage({ type: 'frameError', ts, message: String(err?.message ?? err) });
    } finally {
      bitmap.close();
    }
  }
};
