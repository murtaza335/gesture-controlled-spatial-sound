// @ts-check
// Theme tokens for canvas drawing: canvases can't use var(--x), so they read the same CSS custom properties the
// stylesheets use (layout.css :root, retro.css :root) and stay in step with the theme instead of hard-coding colours.

/** Other names a token is known by in the current stylesheets, tried in order. */
const ALIASES = { 'font-mono': ['f-mono'], 'font-ui': ['f-ui'], 'font-display': ['f-display'] };
/** Used when a property isn't defined (or there is no document, e.g. in tests). */
const FALLBACK = {
  accent: '#e4ff4f',
  text: '#f2efe6',
  muted: '#c9c5b8',
  bg: '#0f0f10',
  'font-mono': "'Space Mono', ui-monospace, monospace",
};

const cache = new Map();

/** The value of CSS custom property `--name` on :root, e.g. token('accent') → '#e4ff4f'. */
export function token(name) {
  if (cache.has(name)) return cache.get(name);
  let v = '';
  if (typeof document !== 'undefined') {
    const cs = getComputedStyle(document.documentElement);
    for (const n of [name, ...(ALIASES[name] ?? [])]) {
      v = cs.getPropertyValue(`--${n}`).trim();
      if (v) break;
    }
  }
  v ||= FALLBACK[name] ?? '';
  if (v) cache.set(name, v); // stylesheets may not be applied on the very first frame: only cache real values
  return v;
}

/** Forget cached values (call after the theme's tokens change). */
export function clearTokenCache() { cache.clear(); }

/** `color` (#rgb, #rrggbb, rgb() or rgba()) at opacity `a`, as an rgba() string for canvas. */
export function alpha(color, a) {
  const c = String(color).trim();
  let r = 255, g = 255, b = 255;
  const hex = c.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const s = hex[1].length === 3 ? [...hex[1]].map((d) => d + d).join('') : hex[1];
    r = parseInt(s.slice(0, 2), 16); g = parseInt(s.slice(2, 4), 16); b = parseInt(s.slice(4, 6), 16);
  } else {
    const m = c.match(/rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i);
    if (m) [r, g, b] = [m[1], m[2], m[3]].map(Number);
  }
  const k = Math.max(0, Math.min(1, Number.isFinite(a) ? a : 1));
  return `rgba(${r},${g},${b},${k})`;
}
