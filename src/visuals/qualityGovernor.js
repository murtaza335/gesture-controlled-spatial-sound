// Picks how much visual detail to draw from how long frames take. Pure: no DOM, no Three.js.
//
// Tiers, best first. Order of sacrifice: particles → multisampling → bloom → pixel ratio.
//   high   everything on
//   medium fewer particles, no multisampling
//   low    also no bloom, and a pixel ratio of 1
// It never drops to the 2D map: it only trims detail. A manual choice (setManual) overrides it.

export const TIERS = ['high', 'medium', 'low'];

const SETTINGS = {
  high: { particles: 1, samples: 4, bloom: true, pixelRatio: 1.5 },
  medium: { particles: 0.4, samples: 0, bloom: true, pixelRatio: 1.5 },
  low: { particles: 0.15, samples: 0, bloom: false, pixelRatio: 1 },
};

/** What to draw at a tier: { particles 0..1, samples (MSAA), bloom, pixelRatio (upper limit) }. */
export function settingsFor(tier) {
  return { ...(SETTINGS[tier] ?? SETTINGS.high) };
}

/**
 * The tier to start at: 'medium' on a machine with 4 or fewer cores or 4 GB or less memory, else 'high'.
 * An unknown value (undefined, as in browsers that don't report it) counts as unknown, not weak.
 * The governor can still step up after a calm spell.
 */
export function startTierFor({ cores, memory } = {}) {
  const weak = (Number.isFinite(cores) && cores > 0 && cores <= 4) || (Number.isFinite(memory) && memory > 0 && memory <= 4);
  return weak ? 'medium' : 'high';
}

/**
 * @param {{stepDownMs?:number, stepUpMs?:number, slowMs?:number, fastMs?:number, start?:string}} [opts]
 *   A smoothed frame time above `slowMs` for `stepDownMs` steps down one tier; below `fastMs` for `stepUpMs` steps up.
 */
export function createQualityGovernor({ stepDownMs = 2000, stepUpMs = 15000, slowMs = 26, fastMs = 19, start = 'high' } = {}) {
  let tier = TIERS.indexOf(start) >= 0 ? start : 'high';
  let manual = null;
  let ema = null;
  let slowSince = null;
  let fastSince = null;

  const idx = () => TIERS.indexOf(manual ?? tier);
  const reset = () => {
    slowSince = null;
    fastSince = null;
  };

  return {
    /** The tier in force: the manual one if set, else the automatic one. */
    get tier() { return manual ?? tier; },
    get manual() { return manual; },
    /** A tier name forces it; null (or 'auto') hands control back to the governor. */
    setManual(t) {
      manual = TIERS.includes(t) ? t : null;
      reset();
    },
    /**
     * Feed one frame. Returns the new tier when it changed, otherwise null.
     * @param {number} frameMs time the frame took
     * @param {number} nowMs
     */
    update(frameMs, nowMs) {
      ema = ema === null ? frameMs : ema + (frameMs - ema) * 0.1; // one slow frame (a hiccup) is not a trend
      if (manual) return null;
      const i = TIERS.indexOf(tier);
      if (ema > slowMs) {
        fastSince = null;
        slowSince ??= nowMs;
        if (nowMs - slowSince >= stepDownMs && i < TIERS.length - 1) {
          tier = TIERS[i + 1];
          reset();
          return tier;
        }
      } else if (ema < fastMs) {
        slowSince = null;
        fastSince ??= nowMs;
        if (nowMs - fastSince >= stepUpMs && i > 0) {
          tier = TIERS[i - 1];
          reset();
          return tier;
        }
      } else {
        reset();
      }
      return null;
    },
    /** Smoothed frame time, for the debug panel. */
    get frameMs() { return ema ?? 0; },
    index: idx,
  };
}
