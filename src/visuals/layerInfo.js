// "What is what" (DJ_PLAN.md D3): every moving thing in each world, and the part of the sound that drives it.
// Plain data plus two helpers; no DOM, no three.js. Each world implements `setLayer(id, on)` for exactly these ids.
import { hzForBand, HI_HZ, LO_HZ } from './reactivity.js';
import { componentsOn } from './roomStyles.js';

/** The parts of the sound a layer can follow. `color` is the legend swatch. */
export const DRIVERS = {
  bass: { label: 'Bass', color: '#f58a3a' },
  mid: { label: 'Mid', color: '#6ae05a' },
  high: { label: 'High', color: '#5aa9ff' },
  wave: { label: 'Waveform', color: '#b58bff', note: 'the shape of the sound over time, the whole mix' },
  bands: { label: 'Every pitch', color: '#ff6fd0', note: 'all 64 ranges of pitch, low to high' },
  hit: { label: 'Beat hits', color: '#ffffff', note: 'a sudden jump in the bass' },
  source: { label: "Each sound's own level", color: '#7aa2ff', note: 'one per sound, in its colour' },
  ambient: { label: 'Not tied to the sound', color: '#8890a8' },
};

/** @type {Record<string, {id:string,label:string,driver:keyof typeof DRIVERS,note:string}[]>} */
export const LAYERS = {
  dj: [
    { id: 'speakers', label: 'Speaker cones', driver: 'bass', note: 'The woofers pump with each bass note' },
    { id: 'rings', label: 'Wave rings', driver: 'bass', note: 'Rings leave every speaker on a bass hit and cross the room' },
    { id: 'lights', label: 'Coloured lights', driver: 'bass', note: 'The two big lights swell: one with the bass, one with the mid' },
    { id: 'floorfx', label: 'Floor shockwave', driver: 'hit', note: 'A ring races across the floor on a bass hit' },
    { id: 'ripples', label: 'Floor ripples', driver: 'source', note: 'Ripples under each sound grow with how loud it is' },
    { id: 'wall', label: 'Spectrum wall', driver: 'bands', note: 'Behind the booth: one bar per range of pitch, low on the left, high on the right' },
    { id: 'stage', label: 'Stage waveform', driver: 'wave', note: 'The glowing line across the stage' },
    { id: 'around', label: 'Waveform rings', driver: 'wave', note: 'The two rings circling you' },
    { id: 'lasers', label: 'Lasers', driver: 'high', note: 'The beams from the ceiling brighten with the high notes' },
    { id: 'haze', label: 'Haze', driver: 'ambient', note: 'Drifting smoke' },
    { id: 'crowd', label: 'Crowd', driver: 'bass', note: 'The dancers bob harder on strong bass' },
    { id: 'discoball', label: 'Disco ball', driver: 'high', note: 'The ball sparkles with the high notes and its light dots drift over the walls' },
    { id: 'heads', label: 'Moving lights', driver: 'mid', note: 'Four spotlights sweep the room and glow with the mid' },
    { id: 'screen', label: 'LED screen', driver: 'bands', note: 'The big screen behind the booth shows the sound as bars, a line or a pattern' },
    { id: 'strobe', label: 'Strobe', driver: 'hit', note: 'A short white flash on strong hits, never more than three a second' },
  ],
  lake: [
    { id: 'ripples', label: 'Water ripples', driver: 'source', note: 'Ripples under each sound grow with how loud it is' },
    { id: 'ring', label: 'Frequency ring', driver: 'bands', note: 'Around the listener in the outside view: bass in front, treble behind' },
    { id: 'dust', label: 'Floating dust', driver: 'ambient', note: 'Drifting specks of light' },
  ],
  hall: [
    { id: 'shafts', label: 'Light shafts', driver: 'mid', note: 'The beams from the windows swell with the mid and the bass' },
    { id: 'ripples', label: 'Floor glow', driver: 'source', note: 'A glow under each sound grows with how loud it is' },
    { id: 'columns', label: 'Columns', driver: 'ambient', note: 'The stone columns' },
    { id: 'dust', label: 'Floating dust', driver: 'ambient', note: 'Drifting specks of light' },
  ],
};

/** The layers of a world. For the club, pass the room settings to leave out the parts this look does not have. */
export function layersFor(world, room = null) {
  const list = LAYERS[world] ?? [];
  if (world !== 'dj' || !room) return list;
  const on = componentsOn(room);
  return list.filter((l) => on[l.id] !== false);
}

const fmtHz = (hz) => (hz >= 1000 ? `${(hz / 1000).toFixed(hz >= 10000 ? 0 : 1)} kHz` : `${Math.round(hz)} Hz`);

/** The frequency range a driver covers, from the current band split (`cfg.bassEnd`, `cfg.midEnd`). */
export function rangeText(driver, cfg) {
  if (driver === 'bass') return `${fmtHz(LO_HZ)} – ${fmtHz(hzForBand(cfg.bassEnd))}`;
  if (driver === 'mid') return `${fmtHz(hzForBand(cfg.bassEnd))} – ${fmtHz(hzForBand(cfg.midEnd))}`;
  if (driver === 'high') return `${fmtHz(hzForBand(cfg.midEnd))} – ${fmtHz(HI_HZ)}`;
  return '';
}

/** Whether a layer is on: not switched off by the user, and not hidden by a solo on another layer. */
export function layerVisible(id, flags, solo) {
  if (flags?.[id] === false) return false;
  return !solo || solo === id;
}
