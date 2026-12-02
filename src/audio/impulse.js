/** Synthetic reverb impulse response: decaying stereo noise. No files needed. */
export function makeImpulse(ctx, { seconds = 2.5, decay = 3 } = {}) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
  }
  return buf;
}

import { bandEnvelope } from './room.js';

/**
 * Samples for a room tail: three bands (lows, mids, highs) that each fade at their own pace, so treble dies first.
 * Left and right use independent noise. Pure: pass `rng` (0..1) for repeatable tests.
 * Returns [left, right] Float32Arrays, peak-normalised to 0.5.
 */
export function renderTail(sampleRate, seconds, bandDecay, rng = Math.random) {
  const len = Math.max(1, Math.floor(sampleRate * seconds));
  const a1 = 1 - Math.exp((-2 * Math.PI * 250) / sampleRate);
  const a2 = 1 - Math.exp((-2 * Math.PI * 2500) / sampleRate);
  const out = [];
  for (let c = 0; c < 2; c++) {
    const d = new Float32Array(len);
    let lp1 = 0;
    let lp2 = 0;
    for (let i = 0; i < len; i++) {
      const n = rng() * 2 - 1;
      lp1 += a1 * (n - lp1);
      lp2 += a2 * (n - lp2);
      const t = i / sampleRate;
      const low = lp1;
      const mid = lp2 - lp1;
      const high = n - lp2;
      d[i] = low * bandEnvelope(t, bandDecay.low) + mid * bandEnvelope(t, bandDecay.mid) + high * bandEnvelope(t, bandDecay.high);
    }
    out.push(d);
  }
  let peak = 1e-9;
  for (const d of out) for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
  for (const d of out) for (let i = 0; i < d.length; i++) d[i] *= 0.5 / peak;
  return out;
}

/** Web Audio buffer made from renderTail. */
export function makeTail(ctx, { seconds, bandDecay }) {
  const [l, r] = renderTail(ctx.sampleRate, seconds, bandDecay);
  const buf = ctx.createBuffer(2, l.length, ctx.sampleRate);
  buf.copyToChannel(l, 0);
  buf.copyToChannel(r, 1);
  return buf;
}
