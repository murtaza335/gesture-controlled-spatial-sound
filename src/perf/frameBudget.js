// How often the main loop draws. Pure: no DOM. (PERF_PLAN.md P1.1)

/**
 * The frame rate to aim for right now: IDLE_FPS while nothing on screen needs to be smooth, else MAX_FPS.
 * Idle means: paused, no input for IDLE_AFTER_MS, no recording, no story, no study task, and nothing moving by itself.
 * @param {{playing:boolean, lastInputAt:number, now:number, recording?:boolean, storyActive?:boolean, studyActive?:boolean, animating?:boolean}} s
 * @param {{MAX_FPS:number, IDLE_FPS:number, IDLE_AFTER_MS:number}} cfg
 */
export function targetFps({ playing, lastInputAt, now, recording = false, storyActive = false, studyActive = false, animating = false }, cfg) {
  const idle = !playing && !recording && !storyActive && !studyActive && !animating && now - (lastInputAt ?? -Infinity) >= cfg.IDLE_AFTER_MS;
  return idle ? cfg.IDLE_FPS : cfg.MAX_FPS;
}

/**
 * Decides, once per requestAnimationFrame, whether this frame is drawn.
 * Keeps an average of `fps` on any refresh rate (on 144 Hz it alternates 2 and 3 refreshes), never runs ahead of
 * the screen, and never bursts to catch up after a pause.
 * @param {{toleranceMs?:number}} [opts] a frame this close to due is drawn, so timing jitter doesn't skip one on a 60 Hz screen
 */
export function createFrameGate({ toleranceMs = 1.5 } = {}) {
  let last = null;
  return {
    /** True when the frame at `now` should be drawn at `fps`. */
    shouldDraw(now, fps) {
      if (last === null) {
        last = now;
        return true;
      }
      const budget = 1000 / fps;
      const elapsed = now - last;
      if (elapsed < budget - toleranceMs) return false;
      // advance on the ideal schedule, but never ahead of now; after a stall, start afresh instead of catching up
      const next = last + budget;
      last = now - next > budget ? now : Math.min(next, now);
      return true;
    },
    reset() { last = null; },
  };
}

/**
 * True when a throttled analyser read is due at time `t` (seconds), `hz` times a second at most.
 * 80 % of the period counts as due, so frame timing jitter at 60 fps still gives every other frame, not every third.
 * A clock that went backwards (a new audio context) is always due.
 */
export function analyseDue(t, lastAt, hz) {
  return t < lastAt || t - lastAt >= 0.8 / hz;
}
