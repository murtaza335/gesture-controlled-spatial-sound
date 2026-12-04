// How strongly the picture reacts to the sound (DJ_PLAN.md D2). Pure: no DOM, no audio nodes.
// It only reshapes numbers on their way to the drawing code; the SOUND is never touched.
// With the default settings every function here returns today's values unchanged.

export const BANDS = 64; // log-spaced analysis bands
export const LO_HZ = 30;
export const HI_HZ = 16000;

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

/** Where a frequency falls on the 64-band log scale (0 … 64, fractional). */
export function bandIndexForHz(hz, n = BANDS) {
  return (n * (Math.log(hz) - Math.log(LO_HZ))) / (Math.log(HI_HZ) - Math.log(LO_HZ));
}

/** The frequency at the lower edge of band `i`. */
export function hzForBand(i, n = BANDS) {
  return Math.exp(Math.log(LO_HZ) + ((Math.log(HI_HZ) - Math.log(LO_HZ)) * i) / n);
}

/** The first band of Mid and the first band of High, from the two crossover frequencies. */
export function bandRanges({ lowMid = 145, midHigh = 2500 } = {}, n = BANDS) {
  const bassEnd = Math.min(n - 2, Math.max(1, Math.round(bandIndexForHz(lowMid, n))));
  const midEnd = Math.min(n - 1, Math.max(bassEnd + 1, Math.round(bandIndexForHz(midHigh, n))));
  return { bassEnd, midEnd };
}

/** How quickly a level rises and falls (per second, for an exponential approach). "normal" is today's feel. */
export const SMOOTHING = {
  fast: { rise: 45, fall: 14 },
  normal: { rise: 30, fall: 6 },
  slow: { rise: 14, fall: 3 },
};

/** The visual settings every drawing routine reads (built by buildVisCfg, never edited per frame except `gain`). */
export const DEFAULT_VIS = Object.freeze({
  sens: 1,
  gate: 0,
  trim: Object.freeze({ bass: 1, mid: 1, high: 1 }),
  bassEnd: 16,
  midEnd: 45,
  rise: 30,
  fall: 6,
  auto: false,
  gain: 1, // automatic-level multiplier (1 unless `auto`)
  layers: Object.freeze({}), // layer id → false when switched off (visuals/layerInfo.js)
  solo: null, // a layer id shown alone for a moment, or null
});

/**
 * Turns the saved settings (`dj.vis`) into the numbers the drawing code uses.
 * Under reduced motion the sensitivity never goes above 100%, so the picture never moves more than it normally would.
 */
export function buildVisCfg(vis, { reduced = false } = {}) {
  const { bassEnd, midEnd } = bandRanges({ lowMid: vis.lowMid, midHigh: vis.midHigh });
  const sm = SMOOTHING[vis.smoothing] ?? SMOOTHING.normal;
  return {
    sens: reduced ? Math.min(1, vis.sens) : vis.sens,
    gate: vis.gate,
    trim: { bass: vis.trim.bass, mid: vis.trim.mid, high: vis.trim.high },
    bassEnd,
    midEnd,
    rise: sm.rise,
    fall: sm.fall,
    auto: !!vis.auto,
    gain: 1,
    layers: vis.layers ?? {},
    solo: null,
  };
}

/** One level (0..1) after the gate and the gain. Identity when gate = 0 and sens × gain = 1. */
export function shapeLevel(v, { sens = 1, gate = 0, gain = 1 } = {}) {
  const x = gate > 0 ? Math.max(0, (v - gate) / (1 - gate)) : v;
  return clamp01(x * sens * gain);
}

/** One analysis band: its range's trim first, then the gate and the gain. */
export function shapeBand(v, i, cfg) {
  const t = i < cfg.bassEnd ? cfg.trim.bass : i < cfg.midEnd ? cfg.trim.mid : cfg.trim.high;
  return shapeLevel(v * t, cfg);
}

/** Average of bands [a, b). */
export function meanBands(bands, a, b) {
  let s = 0;
  for (let i = a; i < b; i++) s += bands[i];
  return s / Math.max(1, b - a);
}

/** The first-order approach used for every level: quick up, slower down. */
export function approach(cur, target, cfg, dt) {
  const rate = target > cur ? cfg.rise : cfg.fall;
  return cur + (target - cur) * (1 - Math.exp(-rate * dt));
}

// ---- automatic level ----
// Follows the loudest recent level slowly, and asks for enough gain to bring it to a lively height.
// A quiet upload then moves the room as much as a loud one; a loud one is left alone (gain never below 1).

export const AUTO = { TARGET: 0.45, MAX_GAIN: 4, PEAK_FALL_PER_S: 0.04, GAIN_RATE: 0.6, FLOOR: 0.02 };

export function createAutoGain() {
  let peak = 0;
  let gain = 1;
  return {
    /** `level` 0..1: the overall loudness this frame. Returns the gain to use. */
    update(level, dt) {
      peak = Math.max(level, peak - AUTO.PEAK_FALL_PER_S * dt);
      const want = Math.min(AUTO.MAX_GAIN, Math.max(1, AUTO.TARGET / Math.max(peak, AUTO.FLOOR)));
      gain += (want - gain) * (1 - Math.exp(-AUTO.GAIN_RATE * dt));
      return gain;
    },
    reset() {
      peak = 0;
      gain = 1;
    },
    get gain() { return gain; },
  };
}
