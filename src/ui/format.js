// @ts-check
// The studio's one number format, so every readout reads the same way: a real minus sign (U+2212, the same
// width as "+", so values don't shift as they cross zero), fixed decimals per unit, and kHz from 1000 Hz up.

const MINUS = '−';

/** `+1.5` / `−1.5` / `0.0`: sign always shown except at zero (which `toFixed` might print as "-0.0"). */
function signed(v, digits) {
  const s = Math.abs(v).toFixed(digits);
  if (Number(s) === 0) return (0).toFixed(digits);
  return `${v > 0 ? '+' : MINUS}${s}`;
}

/** Plain number with a real minus sign. */
function plain(v, digits) {
  const s = Math.abs(v).toFixed(digits);
  return Number(s) === 0 || v >= 0 ? s : `${MINUS}${s}`;
}

export const fmt = {
  /** Gain change: `+6.0 dB`, `−3.0 dB`, `0.0 dB`. */
  db: (v) => `${signed(v, 1)} dB`,
  /** 0…1 (or more) as a whole percentage: `48%`, `150%`. */
  pct: (v) => `${plain(Math.round(v * 100), 0)}%`,
  /** Semitones: `+2.0 st`, `−1.5 st`. */
  st: (v) => `${signed(v, 1)} st`,
  /** Frequency: `850 Hz` below 1 kHz, `2.5 kHz` / `20.0 kHz` above. */
  hz: (v) => (Math.abs(v) >= 1000 ? `${plain(v / 1000, 1)} kHz` : `${plain(Math.round(v), 0)} Hz`),
  /** Milliseconds: `380 ms`. */
  ms: (v) => `${plain(Math.round(v), 0)} ms`,
  /** Speed or scale factor: `1.00×`. */
  x: (v) => `${plain(v, 2)}×`,
  /** Orbit rate, seconds per revolution: `8 s/rev`. */
  rev: (v) => `${plain(Math.round(v), 0)} s/rev`,
};
