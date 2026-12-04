// The music clock (DJ_PLAN.md §4). Pure: no audio nodes, no DOM. Times are AudioContext seconds (`now`);
// positions are track seconds. Pausing is ctx.suspend(), which freezes `now`, so the clock freezes with it.
//
//   position(now) = anchorPos + (now - anchorTime) × speed        (wrapped into the loop, or into the track)
//
// Every change (speed, seek, loop) re-anchors at the current position, so the playhead never jumps by itself.

const wrap = (x, len) => ((x % len) + len) % len;

/**
 * @param {{duration:number, speed?:number, now?:number}} opts
 */
export function createTransport({ duration, speed = 1, now = 0 }) {
  let dur = Math.max(0.001, duration);
  let rate = speed;
  let anchorTime = now;
  let anchorPos = 0;
  /** @type {{a:number,b:number}|null} */
  let loop = null;

  /** Where the playhead is at `t` (track seconds, always inside the track; inside the loop once it has passed B). */
  function position(t) {
    const raw = anchorPos + Math.max(0, t - anchorTime) * rate; // an anchor in the future (a scheduled jump) holds still
    if (loop && raw >= loop.b) return loop.a + wrap(raw - loop.a, loop.b - loop.a);
    return wrap(raw, dur);
  }

  function reanchor(t, pos = position(t)) {
    anchorTime = t;
    anchorPos = pos;
  }

  return {
    get duration() { return dur; },
    get speed() { return rate; },
    get loop() { return loop ? { ...loop } : null; },
    position,
    setSpeed(s, t) {
      reanchor(t);
      rate = Math.max(0.01, s);
    },
    /** Moves the playhead. Clamped into the track. */
    seek(pos, t) {
      anchorTime = t;
      anchorPos = Math.min(Math.max(0, pos), dur - 1e-3);
    },
    /** Sets the loop region. Needs at least `minLen` seconds; returns false (and changes nothing) if it is too short. */
    setLoop(a, b, t, minLen = 0.25) {
      const lo = Math.max(0, Math.min(a, b));
      const hi = Math.min(dur, Math.max(a, b));
      if (hi - lo < minLen) return false;
      reanchor(t);
      loop = { a: lo, b: hi };
      return true;
    },
    clearLoop(t) {
      reanchor(t);
      loop = null;
    },
    /**
     * If the playhead reaches the loop end within `lookahead` seconds, returns { at, to }: the context time to jump
     * back and the position to jump to. The caller schedules the jump; asking again returns the same `at`.
     */
    loopDue(t, lookahead) {
      if (!loop) return null;
      const p = position(t);
      const toEnd = (loop.b - p) / rate;
      if (toEnd > lookahead) return null;
      return { at: t + Math.max(0, toEnd), to: loop.a };
    },
    /** A new track: back to the start, loop cleared, same speed. */
    reset(newDuration, t) {
      dur = Math.max(0.001, newDuration);
      loop = null;
      anchorTime = t;
      anchorPos = 0;
    },
  };
}

/** m:ss for the timeline. */
export function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
