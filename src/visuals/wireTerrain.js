// Neon wireframe hills (the retro start-screen backdrop): a height field seen in
// perspective, drawn as pink grid lines that slowly roll toward the viewer.
// Valley in the middle, hills rising at both sides, like a synthwave horizon.

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{ running?: () => boolean, color?: string }} [opts]
 * @returns {() => void} stop
 */
export function wireTerrain(canvas, opts = {}) {
  const ctx = canvas.getContext('2d');
  const color = opts.color || '228,255,79';
  const running = opts.running || (() => true);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const COLS = 44, ROWS = 30, W = 22, NEAR = 1.2, FAR = 30, CAM = 2.4;
  let raf = 0, w = 0, h = 0, dpr = 1;

  const height = (x, z) => {
    const side = Math.min(1, Math.abs(x) / W) ** 1.6;
    const roll = Math.sin(z * 0.32 + x * 0.21) * 0.5 + Math.sin(z * 0.17 - x * 0.37) * 0.5;
    const bump = Math.exp(-((x - 9) ** 2 + ((z % 18) - 10) ** 2) / 30) * 2.2;
    return side * (9 + 5.5 * roll) + 0.35 * Math.sin(x * 0.6 + z * 0.4) + bump * side;
  };

  function size() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    if (still && raf) raf = requestAnimationFrame(frame);
  }

  function frame(now) {
    if (!running()) { raf = requestAnimationFrame(frame); return; }
    if (canvas.clientWidth !== w || canvas.clientHeight !== h) size();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const t = still ? 0 : now / 1000;
    const shift = (t * 0.9) % 1; // rows slide forward one cell, then wrap
    const f = w * 0.42, cx = w / 2, horizon = h * 0.42;
    const dz = (FAR - NEAR) / ROWS;
    // project every grid point once
    const pts = [];
    for (let r = 0; r <= ROWS; r++) {
      const z = NEAR + (r - shift) * dz;
      const row = [];
      for (let c = 0; c <= COLS; c++) {
        const x = -W + (2 * W * c) / COLS;
        const y = height(x, z + t * 0.9 * dz);
        const zz = Math.max(z, 0.4);
        row.push([cx + (x * f) / zz, horizon + ((CAM - y) * f) / zz / 2.6, zz]);
      }
      pts.push(row);
    }
    ctx.lineWidth = 1.2;
    ctx.shadowColor = `rgba(${color},0.9)`;
    ctx.shadowBlur = 6;
    const alpha = (z) => Math.max(0.08, 1 - z / FAR) * 0.95;
    for (let r = 0; r <= ROWS; r++) { // lines across
      ctx.strokeStyle = `rgba(${color},${alpha(pts[r][0][2])})`;
      ctx.beginPath();
      pts[r].forEach(([x, y], c) => (c ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    }
    for (let c = 0; c <= COLS; c++) { // lines going away
      for (let r = 0; r < ROWS; r++) {
        const a = pts[r][c], b = pts[r + 1][c];
        ctx.strokeStyle = `rgba(${color},${alpha(a[2])})`;
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      }
    }
    if (!still) raf = requestAnimationFrame(frame);
  }

  size();
  raf = requestAnimationFrame(frame);
  addEventListener('resize', size);
  return () => { cancelAnimationFrame(raf); removeEventListener('resize', size); };
}
