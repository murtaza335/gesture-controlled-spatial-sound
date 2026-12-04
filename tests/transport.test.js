import { describe, it, expect } from 'vitest';
import { createTransport, formatTime } from '../src/audio/transport.js';

describe('transport', () => {
  it('counts forward from the context time it was created', () => {
    const t = createTransport({ duration: 20, now: 5 });
    expect(t.position(5)).toBeCloseTo(0);
    expect(t.position(8.5)).toBeCloseTo(3.5);
  });

  it('wraps at the end of the track', () => {
    const t = createTransport({ duration: 10 });
    expect(t.position(23)).toBeCloseTo(3);
  });

  it('a speed change does not move the playhead, then runs at the new speed', () => {
    const t = createTransport({ duration: 100 });
    t.setSpeed(2, 10); // at 10 s the playhead is at 10
    expect(t.position(10)).toBeCloseTo(10);
    expect(t.position(12)).toBeCloseTo(14);
    t.setSpeed(0.5, 12);
    expect(t.position(12)).toBeCloseTo(14);
    expect(t.position(16)).toBeCloseTo(16);
  });

  it('seek jumps and keeps running; it is clamped into the track', () => {
    const t = createTransport({ duration: 30 });
    t.seek(12, 4);
    expect(t.position(4)).toBeCloseTo(12);
    expect(t.position(6)).toBeCloseTo(14);
    t.seek(-5, 6);
    expect(t.position(6)).toBe(0);
    t.seek(999, 6);
    expect(t.position(6)).toBeLessThan(30);
  });

  it('a paused context (time does not advance) keeps the playhead still', () => {
    const t = createTransport({ duration: 30 });
    t.seek(7, 3);
    expect(t.position(3)).toBeCloseTo(7);
    expect(t.position(3)).toBeCloseTo(7);
  });

  describe('loop', () => {
    it('wraps from B back to A', () => {
      const t = createTransport({ duration: 60 });
      expect(t.setLoop(10, 14, 0)).toBe(true);
      t.seek(12, 0);
      expect(t.position(1)).toBeCloseTo(13);
      expect(t.position(3)).toBeCloseTo(11); // passed B at 2 s → 10 + 1
      expect(t.position(7)).toBeCloseTo(11); // 5 s in: 12 + 5 = 17 → 10 + (7 mod 4)
    });

    it('refuses a loop that is too short and leaves things as they were', () => {
      const t = createTransport({ duration: 60 });
      expect(t.setLoop(10, 10.1, 0)).toBe(false);
      expect(t.loop).toBeNull();
    });

    it('accepts A and B in either order and clamps B to the track', () => {
      const t = createTransport({ duration: 20 });
      t.setLoop(18, 5, 0);
      expect(t.loop).toEqual({ a: 5, b: 18 });
      t.setLoop(15, 99, 0);
      expect(t.loop).toEqual({ a: 15, b: 20 });
    });

    it('loopDue reports the exact jump time shortly before B, and the same time when asked again', () => {
      const t = createTransport({ duration: 60 });
      t.setLoop(10, 14, 0);
      t.seek(13.9, 0);
      const d1 = t.loopDue(0, 0.2);
      expect(d1.at).toBeCloseTo(0.1);
      expect(d1.to).toBe(10);
      const d2 = t.loopDue(0.05, 0.2);
      expect(d2.at).toBeCloseTo(0.1);
    });

    it('loopDue is null while B is far away, and with no loop', () => {
      const t = createTransport({ duration: 60 });
      expect(t.loopDue(0, 1)).toBeNull();
      t.setLoop(10, 14, 0);
      t.seek(10, 0);
      expect(t.loopDue(0, 1)).toBeNull();
    });

    it('loopDue accounts for speed', () => {
      const t = createTransport({ duration: 60 });
      t.setLoop(10, 14, 0);
      t.seek(13, 0);
      t.setSpeed(2, 0);
      expect(t.loopDue(0, 1).at).toBeCloseTo(0.5);
    });

    it('clearing the loop keeps the playhead where it is', () => {
      const t = createTransport({ duration: 60 });
      t.setLoop(10, 14, 0);
      t.seek(10, 0);
      t.clearLoop(3);
      expect(t.position(3)).toBeCloseTo(13);
      expect(t.position(8)).toBeCloseTo(18); // no longer wraps at 14
    });
  });

  it('reset starts a new track at 0, clears the loop and keeps the speed', () => {
    const t = createTransport({ duration: 60, speed: 1.5 });
    t.setLoop(1, 5, 0);
    t.reset(30, 100);
    expect(t.duration).toBe(30);
    expect(t.loop).toBeNull();
    expect(t.speed).toBe(1.5);
    expect(t.position(100)).toBe(0);
  });
});

describe('formatTime', () => {
  it('shows minutes and seconds', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(65.9)).toBe('1:05');
    expect(formatTime(-3)).toBe('0:00');
  });
});
