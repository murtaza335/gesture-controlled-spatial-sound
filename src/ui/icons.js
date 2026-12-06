// One small icon set for the whole interface (UX_PLAN.md §8): inline stroke SVG on a 24 px grid,
// 2 px stroke, round caps, drawn in `currentColor`. No icon font and no dependency.
// Static markup in index.html asks for an icon with `data-icon="play"`; `hydrateIcons()` fills those in.

/** name → list of path `d` strings (or a [cx, cy, r] circle). */
export const ICONS = {
  play: ['M8 5.5v13a1 1 0 0 0 1.5.9l10.5-6.5a1 1 0 0 0 0-1.8L9.5 4.6A1 1 0 0 0 8 5.5z'],
  pause: ['M7 5v14', 'M17 5v14'],
  prev: ['M6 5v14', 'M18 6l-9 6 9 6z'],
  next: ['M18 5v14', 'M6 6l9 6-9 6z'],
  plus: ['M12 5v14', 'M5 12h14'],
  sounds: [[7, 8, 3], [17, 8, 3], [12, 17, 3]],
  move: ['M20 12a8 8 0 1 1-3-6.2', 'M17 2v4h4', [12, 12, 1.5]],
  mix: ['M6 4v16', 'M12 4v16', 'M18 4v16', 'M4 14h4', 'M10 8h4', 'M16 12h4'],
  room: ['M3 10l9-6 9 6v10H3z', 'M9 20v-6h6v6'],
  lights: ['M3 12h3l3-7 4 14 3-7h5'],
  watch: ['M4 9V4h5', 'M20 9V4h-5', 'M4 15v5h5', 'M20 15v5h-5'],
  camera: ['M3 7h12v10H3z', 'M15 11l6-3v8l-6-3'],
  unwatch: ['M9 4v5H4', 'M15 4v5h5', 'M9 20v-5H4', 'M15 20v-5h5'],
  gear: [[12, 12, 3], 'M12 2v3', 'M12 19v3', 'M4.9 4.9L7 7', 'M17 17l2.1 2.1', 'M2 12h3', 'M19 12h3', 'M4.9 19.1L7 17', 'M17 7l2.1-2.1'],
  help: ['M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7', 'M12 17.5v.01', [12, 12, 9.5]],
  record: [[12, 12, 5]],
  headphones: ['M4 14v-2a8 8 0 0 1 16 0v2', 'M4 14h3v5H5a1 1 0 0 1-1-1z', 'M20 14h-3v5h2a1 1 0 0 0 1-1z'],
  speaker: ['M5 3h14v18H5z', [12, 15, 3], 'M12 7v.01'],
  mouse: ['M7 8a5 5 0 0 1 10 0v8a5 5 0 0 1-10 0z', 'M12 6v4'],
  hand: ['M12 3v8', 'M8 6v6', 'M16 6v6', 'M5 10v3a7 7 0 0 0 14 0v-5'],
  head: ['M12 3a7 7 0 0 0-7 7c0 3 2 4 2 7v4h8v-3h2v-4l2-1-2-3a7 7 0 0 0-5-7z'],
  eye: ['M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z', [12, 12, 3]],
  eyeOff: ['M3 3l18 18', 'M10.6 5.1A9.7 9.7 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3.2 3.9', 'M6.3 6.4A17 17 0 0 0 2 12s4 7 10 7a9.6 9.6 0 0 0 4-.9'],
  lock: ['M6 11h12v9H6z', 'M8 11V8a4 4 0 0 1 8 0v3'],
  search: [[11, 11, 7], 'M20 20l-4-4'],
  back: ['M15 5l-7 7 7 7'],
  close: ['M6 6l12 12', 'M18 6L6 18'],
  check: ['M5 12l5 5 9-10'],
  loop: ['M17 2l4 4-4 4', 'M3 11V9a3 3 0 0 1 3-3h15', 'M7 22l-4-4 4-4', 'M21 13v2a3 3 0 0 1-3 3H3'],
  speed: ['M12 14l4-5', [12, 14, 1], 'M4 18a9 9 0 1 1 16 0'],
  cube: ['M12 2l9 5v10l-9 5-9-5V7z', 'M3 7l9 5 9-5', 'M12 12v10'],
  flat: ['M3 5h18v14H3z', 'M3 12h18', 'M12 5v14'],
  auto: [[12, 12, 4], 'M12 2v3', 'M12 19v3', 'M2 12h3', 'M19 12h3'],
  accessibility: [[12, 4.5, 1.5], 'M5 8l7 2 7-2', 'M12 10v5', 'M9 21l3-6 3 6'],
  sliders: ['M4 6h10', 'M18 6h2', 'M4 12h4', 'M12 12h8', 'M4 18h12', 'M20 18h0', [16, 6, 2], [10, 12, 2], [18, 18, 2]],
  copy: ['M9 9h11v11H9z', 'M5 15V5h10'],
  mute: ['M4 9h4l5-4v14l-5-4H4z', 'M17 9l4 6', 'M21 9l-4 6'],
  solo: ['M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z'],
  fullscreen: ['M4 9V4h5', 'M20 9V4h-5', 'M4 15v5h5', 'M20 15v5h-5'],
};

const NS = 'http://www.w3.org/2000/svg';

/** Builds an <svg> for `name` (decorative: aria-hidden). Unknown names give an empty icon, never an error. */
export function icon(name, size = 24) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.classList.add('ico');
  for (const part of ICONS[name] ?? []) {
    if (Array.isArray(part)) {
      const c = document.createElementNS(NS, 'circle');
      c.setAttribute('cx', String(part[0]));
      c.setAttribute('cy', String(part[1]));
      c.setAttribute('r', String(part[2]));
      svg.append(c);
    } else {
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('d', part);
      svg.append(p);
    }
  }
  return svg;
}

/** Fills every `[data-icon]` element under `root` with its icon (`data-icon-size` sets the size, default 22). */
export function hydrateIcons(root = document) {
  for (const el of root.querySelectorAll('[data-icon]')) {
    if (el.firstElementChild?.classList?.contains('ico')) continue;
    el.prepend(icon(el.dataset.icon, Number(el.dataset.iconSize) || 22));
  }
}
