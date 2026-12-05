import { CONFIG } from '../config.js';

const W = 1280;
const H = 720;
const STRIP_H = 90;
const CAM_W = 240;
const CAM_H = 180;

/**
 * Stage-only fallback video source (RECORDING_PLAN.md R4): no permission picker.
 * Redraws the main view, camera preview, spectrum strip and demo labels onto a 1280×720 canvas.
 * Call draw(now) once per frame right after the views render (WebGL canvases are only readable then).
 */
export function createStageCapture({ store, canvases, video, hud, getTime }) {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  let active = false;

  function contain(src, x, y, w, h) {
    if (!src || !src.width || !src.height) return;
    const s = Math.min(w / src.width, h / src.height);
    const dw = src.width * s;
    const dh = src.height * s;
    g.drawImage(src, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  }

  function pill(text, x, y, { size = 22, weight = 700, fill = 'rgba(8,10,16,0.75)', color = '#fff' } = {}) {
    g.font = `${weight} ${size}px Inter, sans-serif`;
    const w = g.measureText(text).width + 24;
    g.fillStyle = fill;
    g.beginPath();
    g.roundRect(x, y - size - 4, w, size + 14, 10);
    g.fill();
    g.fillStyle = color;
    g.textBaseline = 'alphabetic';
    g.fillText(text, x + 12, y);
    return w;
  }

  function drawHud(h) {
    const lines = [];
    if (h.banner) lines.push({ t: h.banner, size: 24, weight: 800, banner: true });
    if (h.name) lines.push({ t: h.name, size: 30, weight: 800 });
    if (h.pos) lines.push({ t: h.pos, size: 22, weight: h.grabbed ? 800 : 500 });
    if (h.setting) lines.push({ t: `${h.setting.label}   ${h.setting.value}`, size: 20, weight: 600, bar: h.setting.t });
    let y = H - STRIP_H - 18;
    for (const l of lines.reverse()) {
      if (l.banner) pill(l.t, 20, y, { size: l.size, weight: l.weight, fill: '#e4ff4f', color: '#0f0f10' });
      else pill(l.t, 20, y, { size: l.size, weight: l.weight });
      if (l.bar !== undefined) {
        g.fillStyle = 'rgba(255,255,255,0.25)';
        g.fillRect(20, y + 12, 200, 8);
        g.fillStyle = '#e4ff4f';
        g.fillRect(20, y + 12, 200 * l.bar, 8);
        y -= 8;
      }
      y -= l.size + 22;
    }
  }

  function draw() {
    if (!active) return;
    const st = store.state;
    g.fillStyle = '#0f0f10';
    g.fillRect(0, 0, W, H);
    const use3d = canvases.scene && st.quality === 'high' && (st.view === '3d' || st.immersive);
    contain(use3d ? canvases.scene : canvases.stage, 0, 0, W, H - STRIP_H);
    if (canvases.spectrum) contain(canvases.spectrum, 0, H - STRIP_H, W, STRIP_H);
    if (st.inputMode === 'camera' && video?.videoWidth) {
      g.save();
      g.translate(W - 16, 16);
      g.scale(-1, 1);
      g.globalAlpha = 0.85;
      g.drawImage(video, 0, 0, CAM_W, CAM_H);
      if (canvases.overlay) g.drawImage(canvases.overlay, 0, 0, CAM_W, CAM_H);
      g.restore();
    }
    drawHud(hud.snapshot());
    const r = st.recording;
    if (r.phase === 'countdown') {
      g.fillStyle = 'rgba(8,10,16,0.72)';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#fff';
      g.textAlign = 'center';
      g.font = '800 160px Inter, sans-serif';
      g.fillText(String(r.count), W / 2, H / 2 + 30);
      g.font = '700 36px Inter, sans-serif';
      g.fillText('🎧 Best with headphones', W / 2, H / 2 + 100);
      g.textAlign = 'left';
    } else {
      g.fillStyle = '#ff5a5a';
      g.beginPath();
      g.arc(34, 34, 8, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#fff';
      g.font = '600 20px Inter, sans-serif';
      g.fillText(getTime(), 52, 41);
    }
  }

  return {
    /** Starts drawing and returns a MediaStream with the video track. */
    start() {
      active = true;
      draw();
      return canvas.captureStream(CONFIG.RECORD.FPS);
    },
    stop() {
      active = false;
    },
    draw,
  };
}
