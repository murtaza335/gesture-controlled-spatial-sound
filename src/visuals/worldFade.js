// Changing worlds by fading to dark and back, never by drawing two worlds at once. Pure: no DOM.
//
//   idle → out (0 → 1 over `ms`) → the swap happens at full dark → in (1 → 0 over `ms`) → idle
// A new request while a change is under way just changes where it is heading: the swap still happens once.

export const FADE_MS = 300;

export function createWorldFade({ ms = FADE_MS } = {}) {
  let phase = 'idle'; // 'idle' | 'out' | 'in'
  let t0 = 0;
  let target = null;
  let alpha = 0;

  return {
    get phase() { return phase; },
    get alpha() { return alpha; },
    get busy() { return phase !== 'idle'; },
    /** Ask for a world. Starts fading out (or, if already changing, retargets). */
    request(world, now) {
      target = world;
      if (phase === 'idle') {
        phase = 'out';
        t0 = now;
      }
    },
    /**
     * Call every frame. Returns { alpha (0..1 darkness), swap: world name or null }.
     * `swap` is set on exactly one call per change, when the screen is fully dark.
     */
    update(now) {
      let swap = null;
      if (phase === 'out') {
        alpha = Math.min(1, (now - t0) / ms);
        if (alpha >= 1) {
          swap = target;
          phase = 'in';
          t0 = now;
        }
      } else if (phase === 'in') {
        alpha = Math.max(0, 1 - (now - t0) / ms);
        if (alpha <= 0) {
          phase = 'idle';
        }
      } else {
        alpha = 0;
      }
      return { alpha, swap };
    },
    /** Drops any change in progress (e.g. the 3D view was switched off). */
    cancel() {
      phase = 'idle';
      alpha = 0;
      target = null;
    },
  };
}
