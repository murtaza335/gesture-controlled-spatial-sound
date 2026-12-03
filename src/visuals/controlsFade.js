// How visible the on-screen controls are: full while the person is doing something, gone after a quiet spell.
// Pure: no DOM.

export const HIDE_AFTER_MS = 3000;
export const FADE_MS = 500;

/**
 * @param {number} now ms
 * @param {number} lastInputAt ms of the last pointer, key or hand activity
 * @param {{busy?:boolean, hideAfterMs?:number, fadeMs?:number}} [opts] busy = holding or adjusting something: always visible
 * @returns {number} 0..1
 */
export function controlsAlpha(now, lastInputAt, { busy = false, hideAfterMs = HIDE_AFTER_MS, fadeMs = FADE_MS } = {}) {
  if (busy) return 1;
  const quiet = now - lastInputAt;
  if (quiet <= hideAfterMs) return 1;
  return Math.max(0, 1 - (quiet - hideAfterMs) / fadeMs);
}
