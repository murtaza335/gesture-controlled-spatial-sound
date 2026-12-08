// @ts-check
/**
 * The coach: notices when someone looks stuck and offers one hint (pure; main.js gathers the facts and shows the
 * card). Hints are TIPS ids, so each is shown once per device and the Quick tour brings them back.
 * At most one hint per `gapMs`, and none while something else has the person's attention.
 *
 * @typedef {{
 *   now:number, startedAt:number, quiet:boolean, busy:boolean,
 *   audioWaiting:boolean, playing:boolean, moves:number, lastMoveAt:number,
 *   missesRecent:number, spatialMode:string, inputMode:string, view:string,
 *   toolsOpened:boolean, ownMusic:boolean, seen:(id:string)=>boolean,
 * }} Facts
 *   quiet: the tour, a study run, Watch, First Night, the camera offer or calibration is up: say nothing.
 *   busy: a sound is being held or a setting changed right now.
 *   audioWaiting: the browser is holding the sound until the first click.
 *   missesRecent: presses on empty stage in the last few seconds.
 */

const S = 1000;

/** Rules in priority order: [hint id, when it applies]. */
export const COACH_RULES = [
  ['audioWaiting', (f) => f.audioWaiting && f.now - f.startedAt > 6 * S],
  ['paused', (f) => !f.playing && f.moves === 0 && f.now - f.startedAt > 15 * S], // not after a deliberate pause later on
  ['missedBall', (f) => f.missesRecent >= 3 && f.inputMode === 'mouse'],
  ['firstMove', (f) => f.moves === 0 && f.now - f.startedAt > 25 * S],
  ['headphones', (f) => f.moves >= 1 && f.spatialMode === 'hrtf' && f.now - f.lastMoveAt > 2 * S],
  ['shape', (f) => f.moves >= 2 && !f.toolsOpened && f.now - f.startedAt > 90 * S],
  ['ownMusic', (f) => f.moves >= 2 && !f.ownMusic && f.now - f.startedAt > 4 * 60 * S],
];

/** The hint to offer now, or null. */
export function pickHint(f, rules = COACH_RULES) {
  if (f.quiet || f.busy) return null;
  for (const [id, when] of rules) if (!f.seen(id) && when(f)) return id;
  return null;
}

/** Wraps pickHint with the pacing: at most one hint per `gapMs` (and none in the first `graceMs`). */
export function createCoach({ gapMs = 25 * S, graceMs = 5 * S } = {}) {
  let lastAt = -Infinity;
  return {
    /** @param {Facts} f @returns {string|null} */
    update(f) {
      if (f.now - f.startedAt < graceMs || f.now - lastAt < gapMs) return null;
      const id = pickHint(f);
      if (id) lastAt = f.now;
      return id;
    },
  };
}
