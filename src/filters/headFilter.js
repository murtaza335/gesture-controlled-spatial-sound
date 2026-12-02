// @ts-check
import { OneEuroFilter } from './oneEuroFilter.js';
import { makeNeutral, lerpPose } from '../mapping/headPose.js';

const ROT = /** @type {const} */ (['yaw', 'pitch', 'roll']);
const POS = /** @type {const} */ (['x', 'y', 'z']);
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (u) => u * u * (3 - 2 * u);

/**
 * Steadies raw head poses and handles missing faces. Pure: time is always passed in (ms).
 *  - one-euro smoothing per axis
 *  - a few milliseconds of look-ahead (only while turning) to hide camera delay
 *  - single bad samples are ignored; a jump that persists is accepted
 *  - face lost: hold the last pose, then ease back to neutral
 *  - face back: blend in over REACQUIRE_MS instead of snapping
 * @param {typeof import('../config.js').CONFIG.HEAD} cfg
 */
export function createHeadFilter(cfg) {
  const filters = {};
  const resetFilters = () => {
    for (const k of ROT) filters[k] = new OneEuroFilter(cfg.SMOOTH_ROT);
    for (const k of POS) filters[k] = new OneEuroFilter(cfg.SMOOTH_POS);
  };
  resetFilters();

  let last = null; // { t, pose, vel }
  let lastRaw = null;
  let suspect = 0;
  let blend = null; // { from, start }

  function target(t) {
    if (!last) return { pose: makeNeutral(), status: 'lost' };
    const age = t - last.t;
    if (age <= cfg.TRACKING_FRESH_MS) {
      const speed = Math.hypot(last.vel.yaw, last.vel.pitch);
      const [lo, hi] = cfg.PREDICT_SPEED;
      const fade = clamp01((speed - lo) / (hi - lo));
      const ahead = Math.min(cfg.MAX_PREDICT_MS, cfg.LOOKAHEAD_MS + age) / 1000;
      const pose = { ...last.pose };
      for (const k of ROT) pose[k] += last.vel[k] * ahead * fade;
      return { pose, status: 'tracking' };
    }
    if (age <= cfg.HOLD_LOST_MS) return { pose: last.pose, status: 'holding' };
    const u = clamp01((age - cfg.HOLD_LOST_MS) / cfg.EASE_NEUTRAL_MS);
    return { pose: lerpPose(last.pose, makeNeutral(), smooth(u)), status: 'lost' };
  }

  /** Current output without side effects on the blend state. */
  function evaluate(t) {
    const tg = target(t);
    if (!blend) return tg;
    const w = clamp01((t - blend.start) / cfg.REACQUIRE_MS);
    return { pose: lerpPose(blend.from, tg.pose, smooth(w)), status: tg.status };
  }

  return {
    /** Feed a new raw pose (already relative to neutral), or null when no face was found. */
    push(t, pose) {
      if (!pose) return;
      const gap = last ? t - last.t : Infinity;

      if (lastRaw && gap < 300) {
        const jump = Math.max(...ROT.map((k) => Math.abs(pose[k] - lastRaw[k])));
        if (jump > cfg.MAX_JUMP_DEG) {
          suspect++;
          if (suspect < cfg.MAX_JUMP_FRAMES) return; // ignore a single bad sample
          resetFilters(); // it persisted: believe it
        }
        suspect = 0;
      } else {
        suspect = 0;
      }

      if (last && gap > cfg.TRACKING_FRESH_MS) {
        blend = { from: evaluate(t).pose, start: t }; // face is back: blend in
        if (gap > cfg.TRACKING_FRESH_MS * 2) resetFilters();
      }

      const out = makeNeutral();
      for (const k of ROT) out[k] = filters[k].filter(pose[k], t);
      for (const k of POS) out[k] = filters[k].filter(pose[k], t);
      const vel = { yaw: filters.yaw.dxPrev, pitch: filters.pitch.dxPrev, roll: filters.roll.dxPrev };
      last = { t, pose: out, vel };
      lastRaw = pose;
    },
    /** Pose to use right now. @returns {{pose: import('../mapping/headPose.js').HeadPose, status: 'tracking'|'holding'|'lost'}} */
    poseAt(t) {
      const r = evaluate(t);
      if (blend && t - blend.start >= cfg.REACQUIRE_MS) blend = null;
      return r;
    },
    reset() {
      resetFilters();
      last = null;
      lastRaw = null;
      suspect = 0;
      blend = null;
    },
  };
}
