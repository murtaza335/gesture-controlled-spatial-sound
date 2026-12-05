import { describe, it, expect } from 'vitest';
import { fmt } from '../src/ui/format.js';
import { alpha, token } from '../src/ui/tokens.js';

const MINUS = '−';

describe('fmt: the studio number format', () => {
  it('signs dB and semitones with + and a real minus, one decimal', () => {
    expect(fmt.db(6)).toBe('+6.0 dB');
    expect(fmt.db(-3)).toBe(`${MINUS}3.0 dB`);
    expect(fmt.st(1.5)).toBe('+1.5 st');
    expect(fmt.st(-12)).toBe(`${MINUS}12.0 st`);
  });
  it('never shows a signed or negative zero', () => {
    expect(fmt.db(0)).toBe('0.0 dB');
    expect(fmt.db(-0.01)).toBe('0.0 dB');
    expect(fmt.st(-0)).toBe('0.0 st');
  });
  it('switches to kHz from 1000 Hz', () => {
    expect(fmt.hz(850.4)).toBe('850 Hz');
    expect(fmt.hz(999.4)).toBe('999 Hz');
    expect(fmt.hz(1000)).toBe('1.0 kHz');
    expect(fmt.hz(20000)).toBe('20.0 kHz');
  });
  it('formats percent, ms, speed and orbit rate', () => {
    expect(fmt.pct(0.48)).toBe('48%');
    expect(fmt.pct(1.5)).toBe('150%');
    expect(fmt.ms(380.2)).toBe('380 ms');
    expect(fmt.x(1)).toBe('1.00×');
    expect(fmt.x(0.75)).toBe('0.75×');
    expect(fmt.rev(8)).toBe('8 s/rev');
  });
});

describe('tokens: theme colours for canvas', () => {
  it('turns hex and rgb() into rgba() at an opacity', () => {
    expect(alpha('#e4ff4f', 0.5)).toBe('rgba(228,255,79,0.5)');
    expect(alpha('#fff', 1)).toBe('rgba(255,255,255,1)');
    expect(alpha('rgb(10, 20, 30)', 0.25)).toBe('rgba(10,20,30,0.25)');
    expect(alpha('#000000', 2)).toBe('rgba(0,0,0,1)'); // clamped
  });
  it('falls back to the theme defaults when there is no stylesheet (e.g. in tests)', () => {
    expect(token('accent')).toBe('#e4ff4f');
    expect(token('font-mono')).toMatch(/Space Mono/);
  });
});
