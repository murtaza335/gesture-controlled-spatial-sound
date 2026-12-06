import { describe, it, expect } from 'vitest';
import { fitScale } from '../src/ui/fitScreen.js';

describe('fit screen', () => {
  it('leaves big screens alone', () => {
    expect(fitScale(1920, 1080)).toBe(1);
    expect(fitScale(1280, 720)).toBe(1);
  });
  it('scales small screens by the tighter side', () => {
    expect(fitScale(1024, 720)).toBeCloseTo(0.8);
    expect(fitScale(1280, 576)).toBeCloseTo(0.8);
  });
  it('never gets unreadably small', () => {
    expect(fitScale(100, 100)).toBe(0.4);
  });
});
