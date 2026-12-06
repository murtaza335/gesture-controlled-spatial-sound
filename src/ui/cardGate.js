/**
 * When the bottom-bar setting card (e.g. "Bass +0.0 dB") is shown: only in camera mode, while a
 * left hand is tracked, and for `holdMs` after the hand is lost so tracking flicker (a dropped
 * frame or two) doesn't make it blink. CSS then fades it out.
 */
export function createCardGate(holdMs = 300) {
  let leftSeenAt = -Infinity;
  /** @returns {boolean} whether the card should be visible this frame */
  return function visible(cameraMode, leftHand, now) {
    if (!cameraMode) {
      leftSeenAt = -Infinity; // switching back to camera mode starts hidden
      return false;
    }
    if (leftHand) leftSeenAt = now;
    return now - leftSeenAt < holdMs;
  };
}
