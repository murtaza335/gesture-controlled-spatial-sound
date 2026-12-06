import { defaults as djDefaults } from './djSettings.js';

/**
 * Tiny observable store. `set(patch)` shallow-merges and notifies subscribers.
 */
export function createStore(initial) {
  const state = { ...initial };
  const subs = new Set();
  return {
    state,
    set(patch) {
      Object.assign(state, patch);
      for (const fn of subs) fn(state, patch);
    },
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
  };
}

export const store = createStore({
  started: false,
  inputMode: 'mouse', // 'camera' | 'mouse'
  spatialMode: 'hrtf', // 'hrtf' | 'stereo'
  outputMode: 'orbs', // 'orbs' | 'speakers' (club speakers: DJ Space world and 3D mode only)
  trackIndex: 0,
  tracks: [],
  sources: [], // { id, name, az, el, dist, params }
  focusedSourceId: 0,
  grabbedSourceId: null,
  hoverSourceId: null,
  lastInputAt: 0, // ms of the last pointer, key or hand activity; set directly (no notifications) so the 3D controls can fade when idle
  storyFaced: [], // sound ids the First Night story shows as faced (set directly, like lastInputAt)
  pointerHoverId: null, // the sound under the mouse in the 3D view (the hand's hover is hoverSourceId)
  selectedParam: 'bass',
  applyToneTo: 'focused', // 'focused' | 'all'
  hintActive: false,
  cursor: { right: null, left: null },
  playing: true,
  debug: false,
  a11yMode: false,
  screenOff: false,
  live: { on: false, hear: false }, // listening to another browser tab (LIVE_AUDIO_PLAN.md); hear false = just visualize
  musicTabs: { installed: false, stale: false, tabs: [] }, // Spotify / YouTube tabs found by the companion extension (extension/)
  recording: { phase: 'idle', count: 0, time: '00:00' }, // phase: idle | picking | countdown | recording
  study: { participantId: '', condition: 'gesture', running: null },
  detail: 'auto', // visual detail: 'auto' (the governor decides) | 'high' | 'medium' | 'low'
  quality: 'high', // 'high' = 3D scene on, 'low' = 2D only
  view: 'stage', // which view is large: 'stage' (2D map) or '3d'
  hint: '',
  immersive: false,
  watch: false, // Watch mode: the room and the waves full screen, with one island of controls (UX_PLAN.md §4)
  world: 'dj', // which 3D space: 'dj' (club) | 'lake'
  room: 0, // room ambience amount 0..1
  dj: djDefaults(), // DJ controls (DJ_PLAN.md); replaced by setDj(), read each frame, so it is changed without notifying subscribers
  // optional head-tracking add-on; `pose` is mutated every frame, like `cursor`
  head: { enabled: false, simulate: false, status: 'off', attention: false, inside: false, faced: null, candidate: null, dwell: 0, pose: { yaw: 0, pitch: 0, roll: 0, x: 0, y: 0, z: 0 } },
});
