// The numbers behind the DJ mixer (DJ_PLAN.md D7). Pure: no audio nodes, so they can be tested without a browser.

export const KILL_DB = -80;
export const BEAT_FRACTION = { '1/8': 0.125, '1/4': 0.25, '1/2': 0.5, 1: 1, 2: 2 };
export const MAX_DELAY_S = 2;
export const FILTER = { LP_OPEN_HZ: 20000, LP_CLOSED_HZ: 200, HP_OPEN_HZ: 10, HP_CLOSED_HZ: 8000, DEAD: 0.02 };

/** Gain in dB for one EQ band: its slider, or a kill. */
export function bandDb(mixer, band) {
  return mixer.kill?.[band] ? KILL_DB : mixer[band];
}

/** The sweep filter: negative closes a low-pass (darker), positive closes a high-pass (thinner). 0 = both wide open. */
export function filterFreqs(v) {
  if (Math.abs(v) < FILTER.DEAD) return { lp: FILTER.LP_OPEN_HZ, hp: FILTER.HP_OPEN_HZ };
  if (v < 0) return { lp: FILTER.LP_OPEN_HZ * (FILTER.LP_CLOSED_HZ / FILTER.LP_OPEN_HZ) ** -v, hp: FILTER.HP_OPEN_HZ };
  return { lp: FILTER.LP_OPEN_HZ, hp: FILTER.HP_OPEN_HZ * (FILTER.HP_CLOSED_HZ / FILTER.HP_OPEN_HZ) ** v };
}

/** Echo time in seconds: a musical fraction of the beat when the tempo is known (and it follows the deck speed), else the ms setting. */
export function echoSeconds({ beats, ms, bpm, speed = 1 }) {
  const s = bpm > 0 ? (BEAT_FRACTION[beats] * 60) / (bpm * speed) : ms / 1000;
  return Math.min(MAX_DELAY_S, Math.max(0.03, s));
}

/** Stereo width as a 2×2 mix: 1 = unchanged, 0 = mono, above 1 = wider. */
export function widthMatrix(w) {
  const a = (1 + w) / 2;
  const b = (1 - w) / 2;
  return { ll: a, lr: b, rl: b, rr: a };
}

/** True when the mixer would change nothing (so the effects chain can be skipped). */
export function isNeutral(m) {
  return (
    m.low === 0 && m.mid === 0 && m.high === 0 &&
    !m.kill.low && !m.kill.mid && !m.kill.high &&
    Math.abs(m.filter) < FILTER.DEAD && m.echoMix === 0 && m.flangMix === 0 && m.width === 1
  );
}

/** Tempo from tap times (ms). A gap over 2 s starts over. Returns 0 until there are two taps. */
export function tapTempo(times) {
  let from = 0;
  for (let i = 1; i < times.length; i++) if (times[i] - times[i - 1] > 2000) from = i;
  const t = times.slice(from).slice(-8);
  if (t.length < 2) return 0;
  const avg = (t[t.length - 1] - t[0]) / (t.length - 1);
  return Math.round((60000 / avg) * 10) / 10;
}

/** Where a beat jump lands, wrapped into the track. */
export function beatJumpTo(pos, beats, bpm, speed, duration) {
  if (!(bpm > 0) || !(duration > 0)) return pos;
  const to = pos + (beats * 60) / bpm; // music seconds: the position is already in music time
  return ((to % duration) + duration) % duration;
}

/** Which of 4 hot-cue slots to use for a press: jump if set, otherwise store `pos`. */
export function cueAction(cues, slot) {
  return cues?.[slot] != null ? { jump: cues[slot] } : { set: slot };
}
