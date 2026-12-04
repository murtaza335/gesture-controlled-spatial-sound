// The DJ features' front desk (DJ_PLAN.md). main.js creates one of these and calls update() each frame.
// It owns: the Deck, the extra settings pages, loading/saving, and the study lock. Each feature adds itself through
// `dj.use(feature)`, where a feature is { init(dj), update(now, dt), onSettings(settings, patch) }.
import { createDeck } from '../ui/deck.js';
import { createDjDrawer } from '../ui/djDrawer.js';
import { load, save, update as updateSettings, defaults } from '../state/djSettings.js';

const SAVE_DELAY_MS = 400;

export function createDj({ store, engine, ui, actions, getScene, blocked, deckEl, drawerEl }) {
  const NEUTRAL = defaults();
  const deck = createDeck(deckEl);
  const drawer = createDjDrawer(drawerEl);
  const features = [];
  const byId = {};
  const listeners = new Set();
  let saveTimer = null;

  let wasLocked = false;

  const dj = {
    store,
    engine,
    ui,
    actions,
    getScene, // () => the 3D scene, or null while it is still loading
    blocked, // () => true while something (the First Night story) needs the sounds to stay where its script put them
    deck,
    drawer,
    f: byId, // features by id, for the keyboard and other features
    get settings() { return store.state.dj; },
    /** Everything the DJ features are allowed to do right now (not during a study run). */
    get locked() { return !!store.state.study.running; },
    /** What the sound and picture should use: the user's settings, or the plain defaults during a study run. */
    get active() { return store.state.study.running ? NEUTRAL : store.state.dj; },

    /** Applies a nested patch, e.g. set({ vis: { sens: 2 } }). Validated, saved shortly after, and passed to every feature. */
    set(patch) {
      const next = updateSettings(store.state.dj, patch);
      store.state.dj = next; // read each frame; no store notifications needed
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => save(store.state.dj), SAVE_DELAY_MS);
      for (const f of features) f.onSettings?.(next, patch);
      for (const fn of listeners) fn(next, patch);
      return next;
    },
    /** Panels re-read the settings when something else (a key, a gesture, a preset) changed them. */
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    /** Registers a feature and lets it build its controls. */
    use(feature) {
      features.push(feature);
      if (feature.id) byId[feature.id] = feature;
      feature.init?.(dj);
      return feature;
    },
    /** Opens the settings drawer on one of the DJ pages. */
    openTab(id) {
      ui.showSettings(true);
      drawer.activate(id);
    },
    /** After Start: loads the saved settings and shows the Deck. */
    start() {
      store.state.dj = load();
      for (const f of features) f.onSettings?.(store.state.dj, null);
      for (const fn of listeners) fn(store.state.dj, null);
      deck.show(true);
    },
    /** Once per animation frame. */
    update(now, dt) {
      for (const f of features) f.update?.(now, dt);
    },
    /** A track was loaded (or the whole experience was reset). */
    onTrack(trackName, trackIndex) {
      for (const f of features) f.onTrack?.(trackName, trackIndex);
    },
  };

  store.subscribe((st) => {
    const locked = !!st.study.running;
    deck.setLocked(locked);
    drawer.setLocked(locked);
    if (locked === wasLocked) return;
    wasLocked = locked;
    for (const f of features) f.onLock?.(locked);
  });
  return dj;
}
