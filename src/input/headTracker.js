import { CONFIG } from '../config.js';
import { matrixToPose } from '../mapping/headPose.js';

const BASE = import.meta.env.BASE_URL;

/**
 * Creates the MediaPipe face tracker (head pose only). Tries GPU, falls back to CPU.
 * Loaded lazily by the head-tracking add-on; never created when the add-on is off.
 */
export async function createHeadTracker(videoEl) {
  const { FilesetResolver, FaceLandmarker } = await import('@mediapipe/tasks-vision');
  const vision = await FilesetResolver.forVisionTasks(`${BASE}mediapipe/wasm`);

  const options = (delegate) => ({
    baseOptions: { modelAssetPath: `${BASE}${CONFIG.HEAD.MODEL}`, delegate },
    runningMode: 'VIDEO',
    numFaces: 1,
    outputFacialTransformationMatrixes: true,
    outputFaceBlendshapes: false,
    minFaceDetectionConfidence: 0.5,
    minFacePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });

  let delegate = 'GPU';
  let landmarker;
  try {
    landmarker = await FaceLandmarker.createFromOptions(vision, options('GPU'));
  } catch (err) {
    console.warn('Face GPU delegate failed, using CPU', err);
    delegate = 'CPU';
    landmarker = await FaceLandmarker.createFromOptions(vision, options('CPU'));
  }

  let lastVideoTime = -1;
  let lastTs = 0;
  const stats = { delegate, trackMs: 0, trackFps: 0, raw: null, found: false };
  let fpsCount = 0;
  let fpsStart = performance.now();

  return {
    stats,
    /**
     * Runs detection on new video frames only.
     * @returns {{fresh: boolean, pose: import('../mapping/headPose.js').HeadPose|null}}
     *   `fresh` is true when this call processed a new camera frame; `pose` is raw (not relative to neutral),
     *   or null when no face was found in that frame.
     */
    getSample(now) {
      if (videoEl.readyState < 2 || videoEl.currentTime === lastVideoTime) return { fresh: false, pose: null };
      lastVideoTime = videoEl.currentTime;
      const ts = Math.max(now, lastTs + 1); // must strictly increase
      lastTs = ts;
      const t0 = performance.now();
      const result = landmarker.detectForVideo(videoEl, ts);
      stats.trackMs = performance.now() - t0;
      fpsCount++;
      if (now - fpsStart >= 1000) {
        stats.trackFps = (fpsCount * 1000) / (now - fpsStart);
        fpsCount = 0;
        fpsStart = now;
      }
      const m = result?.facialTransformationMatrixes?.[0];
      if (!m?.data || m.data.length < 16) {
        stats.found = false;
        return { fresh: true, pose: null };
      }
      const pose = matrixToPose(m.data);
      stats.found = true;
      stats.raw = pose;
      return { fresh: true, pose };
    },
    close() {
      landmarker.close();
    },
  };
}
