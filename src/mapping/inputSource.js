// @ts-check
/**
 * Hands and mouse together (pure). With the camera on, the hand leads, but the mouse is never switched off:
 * while the mouse is being used it takes over, and a grab or setting change in progress keeps its source.
 *
 * @typedef {'camera'|'mouse'} Source
 */

/** How long after the last mouse use over the stage the mouse still counts as "in use". */
export const MOUSE_HOLD_MS = 1500;

/**
 * @param {{current:Source, mouseActive:boolean, busy:boolean, calibrating?:boolean}} s
 *   busy: a grab or setting change is in progress (never swap hands mid-gesture).
 * @returns {Source}
 */
export function pickInputSource({ current, mouseActive, busy, calibrating = false }) {
  if (calibrating) return 'camera'; // calibration measures the real hand
  if (busy) return current;
  return mouseActive ? 'mouse' : 'camera';
}

/**
 * "Can't see your hand" nudge: fires once after `afterMs` with the camera on and no hand in view (and the mouse
 * not in use). After a nudge it waits for a hand to be seen, then `againMs` must pass before the next one.
 * @param {{afterMs?:number, againMs?:number}} [o]
 */
export function createNoHandNudge({ afterMs = 6000, againMs = 30000 } = {}) {
  let missingSince = null;
  let nudgedAt = -Infinity;
  let armed = true;
  return {
    /**
     * @param {{now:number, watching:boolean, handSeen:boolean, mouseActive:boolean}} s
     *   watching: hand control is on and the camera is running.
     * @returns {boolean} true when the nudge should be shown now
     */
    update({ now, watching, handSeen, mouseActive }) {
      if (!watching || handSeen || mouseActive) {
        missingSince = null;
        if (handSeen) armed = true;
        return false;
      }
      missingSince ??= now;
      if (armed && now - missingSince >= afterMs && now - nudgedAt >= againMs) {
        armed = false;
        nudgedAt = now;
        return true;
      }
      return false;
    },
  };
}
