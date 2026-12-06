import { describe, it, expect } from 'vitest';
import { createCardGate } from '../src/ui/cardGate.js';

describe('setting card gate (camera mode + left hand)', () => {
  it('is hidden by default and in mouse mode, even with a (simulated) left hand', () => {
    const gate = createCardGate(300);
    expect(gate(true, false, 0)).toBe(false);
    expect(gate(false, true, 100)).toBe(false);
  });

  it('shows while a left hand is tracked in camera mode', () => {
    const gate = createCardGate(300);
    expect(gate(true, true, 1000)).toBe(true);
    expect(gate(true, true, 1016)).toBe(true);
  });

  it('holds for ~300 ms after the hand is lost, so flicker does not blink it', () => {
    const gate = createCardGate(300);
    gate(true, true, 1000);
    expect(gate(true, false, 1100)).toBe(true); // a dropped frame or two
    expect(gate(true, true, 1150)).toBe(true); // hand back: timer restarts
    expect(gate(true, false, 1440)).toBe(true);
    expect(gate(true, false, 1450)).toBe(false); // 300 ms after the last sighting
  });

  it('leaving camera mode hides it at once and forgets the last sighting', () => {
    const gate = createCardGate(300);
    gate(true, true, 1000);
    expect(gate(false, false, 1010)).toBe(false);
    expect(gate(true, false, 1020)).toBe(false);
  });
});
