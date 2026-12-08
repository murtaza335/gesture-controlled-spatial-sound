// Ready-made mixer sounds for the Mix panel: one tap sets EQ, filter, echo, flanger and width together.
// Plain data plus two pure helpers; no DOM, no audio. Anything a preset leaves out goes back to neutral.
import { defaults } from '../state/djSettings.js';

/** @type {{id:string, label:string, title:string, mix:object}[]} */
export const MIX_PRESETS = [
  { id: 'flat', label: 'Flat', title: 'Every mixer effect off: the sound as it comes in', mix: {} },
  { id: 'bass', label: 'Bass boost', title: 'More low end, a touch less top', mix: { low: 5, high: -1 } },
  { id: 'vocal', label: 'Vocal', title: 'Voices forward: less boom, more presence', mix: { low: -6, mid: 3, high: 2 } },
  { id: 'bright', label: 'Bright', title: 'Crisp and airy', mix: { low: -2, high: 5 } },
  { id: 'radio', label: 'Radio', title: 'Thin and boxy, like an old radio', mix: { low: -24, mid: 5, high: -10, filter: 0.35, res: 2, width: 0 } },
  { id: 'underwater', label: 'Underwater', title: 'Muffled, as if heard through water', mix: { filter: -0.7, res: 4, flangMix: 0.3, flangRate: 0.15, flangDepth: 0.6 } },
  { id: 'bigroom', label: 'Big room', title: 'Wide with a beat-timed echo', mix: { low: 2, echoMix: 0.25, echoBeats: '1/4', echoFb: 0.35, width: 1.3 } },
  { id: 'dreamy', label: 'Dreamy', title: 'Soft top, slow swirl and a long echo', mix: { high: -4, echoMix: 0.3, echoBeats: '1/2', echoFb: 0.5, flangMix: 0.25, flangRate: 0.1, flangDepth: 0.7, width: 1.4 } },
];

/** The mixer fields a preset sets: everything except the tempo and the hot cues, which belong to the track. */
function neutral() {
  const { cues: _c, bpm: _b, ...rest } = defaults().mixer;
  return rest;
}

/** The full mixer patch for a preset (neutral values plus the preset's own), or null for an unknown id. */
export function mixPreset(id) {
  const p = MIX_PRESETS.find((x) => x.id === id);
  if (!p) return null;
  const base = neutral();
  return { ...base, ...p.mix, kill: { ...base.kill, ...(p.mix.kill ?? {}) } };
}

/** Which preset the mixer matches right now, or null once someone has turned a knob away from it. */
export function matchPreset(mixer) {
  for (const p of MIX_PRESETS) {
    const want = mixPreset(p.id);
    const same = Object.entries(want).every(([k, v]) =>
      k === 'kill' ? ['low', 'mid', 'high'].every((b) => !!mixer?.kill?.[b] === v[b]) : mixer?.[k] === v);
    if (same) return p.id;
  }
  return null;
}
