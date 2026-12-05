import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

// WCAG 2.x contrast ratios for the colour tokens in layout.css (UI_PLAN.md §3).
const css = readFileSync(new URL('../src/ui/layout.css', import.meta.url), 'utf8');
const root = css.match(/:root\s*{([^}]*)}/)[1];
const token = (name) => {
  const m = root.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!m) throw new Error(`missing colour token --${name}`);
  return m[1];
};

function lum(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export function ratio(a, b) {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('text contrast (≥ 4.5:1)', () => {
  const surfaces = ['bg', 'bg2', 'panel'];
  for (const fg of ['text', 'muted', 'accent', 'ok', 'danger', 'left', 'right']) {
    for (const bg of surfaces) {
      it(`${fg} on ${bg}`, () => expect(ratio(token(fg), token(bg))).toBeGreaterThanOrEqual(4.5));
    }
  }
  it('dark text on the accent fill of primary buttons', () => expect(ratio(token('bg'), token('accent'))).toBeGreaterThanOrEqual(4.5));
});

describe('colours added by the connected interface (UX_PLAN.md)', () => {
  const surfaces = ['bg', 'bg2', 'panel'];
  for (const bg of surfaces) {
    it(`soft text #c9d0e2 on ${bg}`, () => expect(ratio('#c9d0e2', token(bg))).toBeGreaterThanOrEqual(4.5));
    it(`tour body text #dfe4f2 on ${bg}`, () => expect(ratio('#dfe4f2', token(bg))).toBeGreaterThanOrEqual(4.5));
    it(`orbit mark (accent2) on ${bg}`, () => expect(ratio(token('accent2'), token(bg))).toBeGreaterThanOrEqual(3));
  }
  it('dark text on the filled tool, choice and play buttons', () => {
    expect(ratio(token('bg'), token('accent'))).toBeGreaterThanOrEqual(4.5);
    expect(ratio('#0a0c12', '#e8ecf6')).toBeGreaterThanOrEqual(4.5); // Watch mode's round play button
  });
});

describe('non-text contrast (≥ 3:1)', () => {
  for (const bg of ['bg', 'bg2', 'panel']) {
    it(`control edge on ${bg}`, () => expect(ratio(token('edge'), token(bg))).toBeGreaterThanOrEqual(3));
    it(`accent (focus ring, active controls) on ${bg}`, () => expect(ratio(token('accent'), token(bg))).toBeGreaterThanOrEqual(3));
  }
});

describe('size rules', () => {
  it('no declared font size under 12px', () => {
    const small = [...css.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)].filter((m) => Number(m[1]) < 12);
    expect(small.map((m) => m[0])).toEqual([]);
  });
});
