// Small screens: the layout never changes, the whole app just scales down evenly (like "fit to page").
// The screen is designed for DESIGN_W × DESIGN_H; anything smaller is zoomed out to fit. Bigger screens are left at 100%.

export const DESIGN_W = 1280;
export const DESIGN_H = 720;

/** Scale 0..1 for a window of this size. */
export function fitScale(w, h) {
  return Math.max(0.4, Math.min(1, w / DESIGN_W, h / DESIGN_H));
}

export function initFitScreen(el, win = window) {
  const apply = () => {
    const z = fitScale(win.innerWidth, win.innerHeight);
    if (z >= 1) {
      el.style.zoom = '';
      el.style.width = '';
      el.style.height = '';
      return;
    }
    el.style.zoom = String(z);
    // lengths inside a zoomed box are multiplied by z, so ask for 1/z of the window to fill it exactly
    el.style.width = `${win.innerWidth / z}px`;
    el.style.height = `${win.innerHeight / z}px`;
  };
  apply();
  win.addEventListener('resize', apply);
  return apply;
}
