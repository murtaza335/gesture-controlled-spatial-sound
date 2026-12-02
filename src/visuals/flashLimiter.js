// Photosensitivity guard: every big brightness jump (a "flash") asks this first.
// At most `maxPerSec` flashes in any one-second window (WCAG 2.3.1 allows 3).
// Under reduced motion no sharp flash is allowed at all: effects fade slowly instead.

export function createFlashLimiter({ maxPerSec = 3, reduced = false } = {}) {
  const times = [];
  return {
    /** Returns true if a flash at time `t` (seconds) is allowed, and records it. */
    accept(t) {
      if (reduced) return false;
      while (times.length && t - times[0] >= 1) times.shift();
      if (times.length >= maxPerSec) return false;
      times.push(t);
      return true;
    },
    reset() {
      times.length = 0;
    },
  };
}
