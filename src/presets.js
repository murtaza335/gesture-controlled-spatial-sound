// Ready-made scenes: one tap sets the place, the music, the output and the room echo together. Plain data plus one
// pure helper; no DOM, no audio.

export const WORLDS = ['dj', 'lake', 'hall'];
export const OUTPUTS = ['orbs', 'speakers'];

/**
 * @typedef {{id:string, label:string, blurb:string, world:string, track:string, output:string, room:number}} Preset
 * `track` is a track's name; `room` is the room ambience amount 0..1.
 */
/** @type {Preset[]} */
export const PRESETS = [
  { id: 'club', label: 'Club', blurb: 'Loud and tight: the band through the club speakers', world: 'dj', track: 'Demo Band', output: 'speakers', room: 0.4 },
  { id: 'forest', label: 'Forest', blurb: 'A quiet night by the lake, sounds all around you', world: 'lake', track: 'Night Garden', output: 'orbs', room: 0.6 },
  { id: 'cathedral', label: 'Cathedral', blurb: 'Rain and bells in a long stone hall', world: 'hall', track: 'Rain and Bells', output: 'orbs', room: 0.8 },
];

/**
 * Turns a preset into concrete choices for the current app.
 * @param {Preset} preset
 * @param {{name:string}[]} tracks the tracks available
 * @param {{spatialMode?:string, studyRunning?:boolean}} [ctx]
 * @returns {{world:string, trackIndex:number|null, output:string, room:number, notes:string[]}}
 *   `trackIndex` is null when the track isn't there (the music is left as it is).
 *   `output` falls back to 'orbs' when speakers can't be used; `notes` says why.
 */
export function resolvePreset(preset, tracks, { spatialMode = 'hrtf', studyRunning = false } = {}) {
  const notes = [];
  const idx = tracks.findIndex((t) => t.name === preset.track);
  if (idx < 0) notes.push(`The track "${preset.track}" is not available, so the music stays as it is.`);
  let output = OUTPUTS.includes(preset.output) ? preset.output : 'orbs';
  if (output === 'speakers' && preset.world !== 'dj') {
    output = 'orbs';
    notes.push('The speakers are only in the club.');
  }
  if (output === 'speakers' && spatialMode !== 'hrtf') {
    output = 'orbs';
    notes.push('Speakers need 3D sound, not plain stereo.');
  }
  if (output === 'speakers' && studyRunning) {
    output = 'orbs';
    notes.push('Speakers are off during study runs.');
  }
  return {
    world: WORLDS.includes(preset.world) ? preset.world : 'dj',
    trackIndex: idx < 0 ? null : idx,
    output,
    room: Math.min(1, Math.max(0, preset.room ?? 0)),
    notes,
  };
}

export function presetById(id) {
  return PRESETS.find((p) => p.id === id) ?? null;
}
