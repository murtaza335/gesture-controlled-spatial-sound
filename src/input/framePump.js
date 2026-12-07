// Pure helpers for feeding camera frames to the tracking worker (PERF_PLAN.md P4). No DOM, no MediaPipe.

/**
 * At most one frame in flight: a new camera frame is sent only when the last one came back; otherwise it is
 * dropped (never queued), so the worker always works on a recent frame and latency can't build up.
 */
export function createInFlight() {
  let busy = false;
  let sentAt = 0;
  return {
    get busy() { return busy; },
    /** True (and marks busy) when a frame may be sent now. A frame stuck longer than `stuckMs` is given up on. */
    trySend(now, stuckMs = 1000) {
      if (busy && now - sentAt < stuckMs) return false;
      busy = true;
      sentAt = now;
      return true;
    },
    /** The frame came back (or failed): the next one may go. */
    done() { busy = false; },
  };
}

/** True while a consumer has asked for results within `windowMs`: models nobody polls don't run. */
export function wanted(lastPollAt, now, windowMs = 250) {
  return now - lastPollAt <= windowMs;
}

/** MediaPipe's VIDEO mode needs strictly increasing timestamps. */
export function nextTs(lastTs, now) {
  return Math.max(now, lastTs + 1);
}

/**
 * The head tracker's contract: `take()` gives `{ fresh: true, pose }` exactly once per new face result,
 * then `{ fresh: false, pose: null }` until the next one. `pose` is null when that frame had no face.
 */
export function createSampleSlot() {
  let pending = null;
  return {
    put(pose) { pending = { fresh: true, pose: pose ?? null }; },
    take() {
      if (!pending) return { fresh: false, pose: null };
      const s = pending;
      pending = null;
      return s;
    },
  };
}

/** Counts results per second for the debug panel. */
export function createRateMeter() {
  let count = 0;
  let start = null;
  let rate = 0;
  return {
    tick(now) {
      start ??= now;
      count++;
      if (now - start >= 1000) {
        rate = (count * 1000) / (now - start);
        count = 0;
        start = now;
      }
      return rate;
    },
    get rate() { return rate; },
  };
}
