// @ts-check
/**
 * "Look to listen" (pure). The sound you face for a moment comes forward; the others dip a little.
 *  - a source must stay inside CONE_DEG of where you face for DWELL_MS before it counts
 *  - once chosen it stays chosen until you look more than EXIT_DEG away (no flutter)
 *  - while `paused` (grabbing, adjusting, using the panel) nothing changes
 */
const DEG = Math.PI / 180;

/** Angle in degrees between the facing direction (yaw, pitch) and a source direction (az, el). */
export function angleBetween(yaw, pitch, az, el) {
  const f = [Math.sin(yaw * DEG) * Math.cos(pitch * DEG), Math.sin(pitch * DEG), -Math.cos(yaw * DEG) * Math.cos(pitch * DEG)];
  const s = [Math.sin(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG), -Math.cos(az * DEG) * Math.cos(el * DEG)];
  const d = f[0] * s[0] + f[1] * s[1] + f[2] * s[2];
  return Math.acos(Math.min(1, Math.max(-1, d))) / DEG;
}

/** @param {{CONE_DEG:number, EXIT_DEG:number, DWELL_MS:number}} cfg */
export function createAttention(cfg) {
  let faced = null;
  let cand = null; // { id, since }

  return {
    /**
     * @param {number} now ms
     * @param {{yaw:number, pitch:number}} pose
     * @param {{id:number, az:number, el:number}[]} sources
     * @param {boolean} paused
     * @returns {{faced:number|null, candidate:number|null, progress:number}}
     */
    update(now, pose, sources, paused = false) {
      if (paused) {
        cand = null;
        return { faced, candidate: null, progress: 0 };
      }
      const ang = new Map(sources.map((s) => [s.id, angleBetween(pose.yaw, pose.pitch, s.az, s.el)]));
      if (faced !== null && !(ang.has(faced) && ang.get(faced) <= cfg.EXIT_DEG)) faced = null;

      if (faced === null) {
        let best = null;
        for (const s of sources) {
          const a = ang.get(s.id);
          if (a <= cfg.CONE_DEG && (best === null || a < ang.get(best))) best = s.id;
        }
        if (best === null) cand = null;
        else if (cand?.id !== best) cand = { id: best, since: now };
        else if (now - cand.since >= cfg.DWELL_MS) {
          faced = best;
          cand = null;
        }
      } else {
        cand = null;
      }
      return {
        faced,
        candidate: cand ? cand.id : null,
        progress: cand ? Math.min(1, (now - cand.since) / cfg.DWELL_MS) : 0,
      };
    },
    reset() {
      faced = null;
      cand = null;
    },
  };
}

/** dB per source: the faced one is boosted, the rest dip; with nothing faced everything is 0 dB. */
export function attentionGains(facedId, sources, { BOOST_DB, DUCK_DB }) {
  return new Map(sources.map((s) => [s.id, facedId === null ? 0 : s.id === facedId ? BOOST_DB : DUCK_DB]));
}
