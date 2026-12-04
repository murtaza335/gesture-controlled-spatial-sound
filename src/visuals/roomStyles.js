// DJ room looks and colours (DJ_PLAN.md D6). Pure data and small helpers: no DOM, no three.js.

/** Every part the club can have. `layer` ones are also switches in the legend. */
export const COMPONENTS = ['speakers', 'rings', 'stage', 'around', 'wall', 'lasers', 'haze', 'crowd', 'discoball', 'heads', 'screen', 'strobe'];

/** Parts that cost the most to draw, first to go when the governor needs to save frames. */
export const HEAVIEST_FIRST = ['haze', 'crowd', 'heads', 'lasers', 'discoball', 'rings', 'around'];

const on = (...ids) => Object.fromEntries(COMPONENTS.map((c) => [c, ids.includes(c)]));

/**
 * base: wall/room tint (rgb 0..1) · strip: glowing wall strips · grid: faint wall grid · floor: default floor look ·
 * light: brightness of the two big lights · palette: the colours it suggests · comp: which parts it has by default.
 */
export const STYLE_DEFS = {
  neon: { label: 'Neon', base: [0.012, 0.008, 0.026], strip: 1, grid: 1, floor: 'tiles', light: 1, palette: 'cyber', comp: on('speakers', 'rings', 'stage', 'around', 'wall', 'lasers', 'haze') },
  realistic: { label: 'Realistic club', base: [0.045, 0.034, 0.04], strip: 0.18, grid: 0, floor: 'lit', light: 0.75, palette: 'tungsten', comp: on('speakers', 'stage', 'crowd', 'heads', 'screen', 'haze') },
  warehouse: { label: 'Warehouse', base: [0.03, 0.03, 0.034], strip: 0.4, grid: 0.2, floor: 'plain', light: 0.8, palette: 'mono', comp: on('speakers', 'lasers', 'haze', 'crowd', 'wall') },
  disco: { label: 'Disco', base: [0.04, 0.012, 0.05], strip: 1.3, grid: 0.6, floor: 'lit', light: 1.1, palette: 'sunset', comp: on('speakers', 'rings', 'discoball', 'crowd', 'lasers', 'stage') },
  rooftop: { label: 'Rooftop night', base: [0.01, 0.018, 0.05], strip: 0.12, grid: 0, floor: 'plain', light: 0.7, palette: 'ice', comp: on('speakers', 'crowd', 'heads', 'stage', 'around') },
};

/** Three colours each: colour A, colour B, accent. */
export const PALETTE_COLORS = {
  cyber: ['#19e6ff', '#ff26b3', '#4dff59'],
  sunset: ['#ff7a18', '#ff2a6d', '#ffd23f'],
  acid: ['#b6ff00', '#00ffa3', '#ff00e5'],
  ice: ['#8fdcff', '#6a8cff', '#e6f6ff'],
  mono: ['#ffffff', '#9aa7c0', '#cfd8ff'],
  tungsten: ['#ffb347', '#ff8a3d', '#ffe2a8'],
};

export const PALETTE_LABEL = { cyber: 'Cyber', sunset: 'Sunset', acid: 'Acid', ice: 'Ice', mono: 'Mono', tungsten: 'Tungsten', custom: 'Custom' };

export const FLOOR_MODES = ['tiles', 'grid', 'lit', 'plain'];

export function hexToRgb(hex) {
  const n = parseInt(String(hex).slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function rgbToHex([r, g, b]) {
  const c = (v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

/** Turns a colour round the colour wheel by `deg` degrees (keeps brightness and strength). */
export function shiftHue(hex, deg) {
  const [r, g, b] = hexToRgb(hex);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let hh = 0;
  if (d > 0) {
    if (max === r) hh = ((g - b) / d) % 6;
    else if (max === g) hh = (b - r) / d + 2;
    else hh = (r - g) / d + 4;
  }
  hh = (((hh * 60 + deg) % 360) + 360) % 360;
  const s = max === 0 ? 0 : d / max;
  const f = (n) => {
    const k = (n + hh / 60) % 6;
    return max - max * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return rgbToHex([f(5), f(3), f(1)]);
}

/** The three colours in use: the palette's, or the user's own when the palette is "custom". */
export function resolveColors(room) {
  const p = PALETTE_COLORS[room.palette];
  const [a, b, accent] = p ?? [room.colorA, room.colorB, room.accent];
  return { a, b, accent };
}

/** Which parts are present: the style's own list, with the user's on/off choices on top. */
export function componentsOn(room) {
  const base = STYLE_DEFS[room.style]?.comp ?? STYLE_DEFS.neon.comp;
  const out = {};
  for (const c of COMPONENTS) out[c] = typeof room.comp?.[c] === 'boolean' ? room.comp[c] : base[c];
  return out;
}

/** Same, but the heaviest parts switched off first until at most `keep` of them remain (the frame-rate governor). */
export function lightened(on, keep) {
  const out = { ...on };
  let left = HEAVIEST_FIRST.filter((c) => out[c]).length;
  for (const c of HEAVIEST_FIRST) {
    if (left <= keep) break;
    if (out[c]) { out[c] = false; left--; }
  }
  return out;
}

export function floorMode(room) {
  return room.floor === 'auto' ? STYLE_DEFS[room.style]?.floor ?? 'tiles' : room.floor;
}
