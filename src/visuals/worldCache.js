// Which worlds that are out of sight should be thrown away to free graphics memory. Pure: no DOM, no Three.js.

export const KEEP_HIDDEN_MS = 30000;

/**
 * @param {Record<string, number>} hiddenAt  world name → time (ms) it was hidden; absent while it is the one on show
 * @param {number} now ms
 * @returns {string[]} names that have been hidden for at least `keepMs`
 */
export function worldsToDispose(hiddenAt, now, keepMs = KEEP_HIDDEN_MS) {
  return Object.entries(hiddenAt)
    .filter(([, t]) => now - t >= keepMs)
    .map(([name]) => name);
}
