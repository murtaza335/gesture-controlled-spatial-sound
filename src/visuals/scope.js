import { DEFAULT_VIS, shapeBand, hzForBand, bandIndexForHz } from './reactivity.js';

/** Bars drawn in the sidebar spectrum: few enough to read at sidebar width. */
export const SCOPE_BANDS = 28;

/**
 * Waveform + log-spaced spectrum, drawn from the master analyser into two canvases that sit
 * under the Tone card in the right sidebar. Each canvas is sized to its own CSS box times
 * devicePixelRatio, and kept in step with a ResizeObserver, so nothing is cropped or stretched.
 */
export function createScope(waveCanvas, specCanvas, { bands = SCOPE_BANDS } = {}) {
  const wctx = waveCanvas.getContext('2d');
  const sctx = specCanvas.getContext('2d');
  let dpr = 1;
  const size = { ww: 0, wh: 0, sw: 0, sh: 0 };
  const bars = new Float32Array(bands);
  // each drawn band's trim range is looked up on the shared 64-band scale (reactivity.js),
  // by its centre frequency, so Bass / Mid / High trims stay at the same Hz as in the 3D scene
  const trimIndex = Array.from({ length: bands }, (_, b) => Math.floor(bandIndexForHz(Math.sqrt(hzForBand(b, bands) * hzForBand(b + 1, bands)))));
  let time = null;
  let freq = null;

  function resize() {
    dpr = window.devicePixelRatio || 1;
    for (const [c, kw, kh] of [[waveCanvas, 'ww', 'wh'], [specCanvas, 'sw', 'sh']]) {
      const r = c.getBoundingClientRect();
      size[kw] = r.width;
      size[kh] = r.height;
      c.width = Math.max(1, Math.round(r.width * dpr));
      c.height = Math.max(1, Math.round(r.height * dpr));
    }
  }
  const ro = new ResizeObserver(resize);
  ro.observe(waveCanvas);
  ro.observe(specCanvas);
  // moving the window to another screen (or zooming) changes devicePixelRatio without resizing the canvases
  (function watchDpr() {
    matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`).addEventListener?.('change', () => { resize(); watchDpr(); }, { once: true });
  })();
  resize();

  return {
    render(analyser, sampleRate, cfg = DEFAULT_VIS) {
      if (!analyser) return;
      if (!time) {
        time = new Uint8Array(analyser.fftSize);
        freq = new Uint8Array(analyser.frequencyBinCount);
      }
      analyser.getByteTimeDomainData(time);
      analyser.getByteFrequencyData(freq);
      const { ww, wh, sw, sh } = size;

      // waveform
      if (ww > 0 && wh > 0) {
        wctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        wctx.clearRect(0, 0, ww, wh);
        wctx.strokeStyle = 'rgba(255,255,255,0.07)';
        wctx.lineWidth = 1;
        wctx.beginPath();
        wctx.moveTo(0, wh / 2);
        wctx.lineTo(ww, wh / 2);
        wctx.stroke();
        const grad = wctx.createLinearGradient(0, 0, ww, 0);
        grad.addColorStop(0, '#e4ff4f');
        grad.addColorStop(1, '#8ff0c4');
        wctx.strokeStyle = grad;
        wctx.lineWidth = 1.6;
        wctx.shadowColor = 'rgba(228,255,79,0.45)';
        wctx.shadowBlur = 6;
        wctx.beginPath();
        const step = Math.max(1, Math.floor(time.length / ww / 2));
        const wk = cfg.sens * cfg.gain;
        for (let i = 0, x = 0; i < time.length; i += step, x = (i / time.length) * ww) {
          const y = wh / 2 + Math.max(-1, Math.min(1, ((time[i] - 128) / 128) * wk)) * (wh / 2 - 4);
          if (i === 0) wctx.moveTo(x, y);
          else wctx.lineTo(x, y);
        }
        wctx.stroke();
        wctx.shadowBlur = 0;
      }

      // spectrum: `bands` log-spaced bands across the same 30 Hz … 16 kHz range as reactivity.js
      if (sw > 0 && sh > 0) {
        sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        sctx.clearRect(0, 0, sw, sh);
        const binHz = sampleRate / analyser.fftSize;
        const bw = sw / bands;
        for (let b = 0; b < bands; b++) {
          const i0 = Math.max(0, Math.floor(hzForBand(b, bands) / binHz));
          const i1 = Math.min(freq.length - 1, Math.max(i0, Math.ceil(hzForBand(b + 1, bands) / binHz)));
          let m = 0;
          for (let i = i0; i <= i1; i++) m = Math.max(m, freq[i]);
          const v = shapeBand(m / 255, trimIndex[b], cfg);
          // fast attack, smooth fall
          bars[b] = v > bars[b] ? v : bars[b] * 0.85 + v * 0.15;
          const hue = 25 + (185 * b) / bands; // warm bass → cool treble
          const h = Math.max(2, bars[b] * (sh - 4));
          sctx.fillStyle = `hsl(${hue} 90% ${45 + bars[b] * 25}%)`;
          sctx.beginPath();
          sctx.roundRect(b * bw + 1, sh - h, Math.max(1, bw - 2), h, 2);
          sctx.fill();
        }
      }
    },
  };
}
