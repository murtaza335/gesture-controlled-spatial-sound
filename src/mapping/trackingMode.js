// @ts-check
/**
 * Who owns the camera. Exactly one tracker runs at a time:
 *   head add-on on  → 'head'  (hand tracking paused, input is the mouse)
 *   head add-on off → 'hands' in camera input mode, otherwise 'none'
 * Pure functions: main.js applies the results.
 *
 * @typedef {'camera'|'mouse'} InputMode
 */

/** @param {{headOn:boolean, inputMode:InputMode, hasHandTracker:boolean}} s @returns {'head'|'hands'|'none'} */
export function activeTracker({ headOn, inputMode, hasHandTracker }) {
  if (headOn) return 'head';
  return inputMode === 'camera' && hasHandTracker ? 'hands' : 'none';
}

/** Turning the add-on on: remember the input mode and use the mouse. */
export function enableHead({ inputMode }) {
  return { inputMode: /** @type {InputMode} */ ('mouse'), restore: inputMode };
}

/** Turning it off: go back to the remembered mode if hand tracking can run there. */
export function disableHead({ restore, hasHandTracker }) {
  return { inputMode: /** @type {InputMode} */ (restore === 'camera' && hasHandTracker ? 'camera' : 'mouse') };
}

/**
 * The user picks an input mode while the add-on is on.
 * Choosing Camera (hand gestures) turns the add-on off first, so there is one clear owner of the camera.
 */
export function requestInput({ headOn, mode }) {
  if (headOn && mode === 'camera') return { turnHeadOff: true, inputMode: /** @type {InputMode} */ ('camera') };
  return { turnHeadOff: false, inputMode: mode };
}
