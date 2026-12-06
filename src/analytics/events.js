// @ts-check
// Pure part of the analytics layer (ANALYTICS_PLAN.md §4): the event catalogue, the property allow-list, the
// throttle and the session aggregator. No DOM, no posthog-js, so all of it is unit-tested in node.

/** Every event the app may send, and the property keys each one may carry. Anything else is dropped. */
export const EVENTS = {
  cta_clicked: ['cta'],
  experience_started: ['entry_mode', 'camera_requested'],
  camera_started: ['context'],
  camera_failed: ['context', 'reason'],
  hand_tracker_failed: ['reason'],
  first_gesture_detected: ['gesture', 'ms_since_start'],
  calibration_started: [],
  calibration_cancelled: [],
  calibration_reset: [],
  tour_started: [],
  tour_completed: [],
  tour_skipped: ['step'],
  track_changed: ['track_kind', 'track_index'],
  live_audio_started: ['via', 'hear'],
  live_audio_failed: ['reason'],
  live_audio_stopped: ['seconds'],
  world_changed: ['from', 'to'],
  preset_applied: ['preset_id'],
  room_changed: ['room'],
  output_changed: ['mode'],
  spatial_mode_changed: ['mode'],
  dj_tool_opened: ['tool'],
  dj_action_used: ['action'],
  param_adjusted: ['param', 'via'],
  story_offered: [],
  story_started: [],
  story_completed: [],
  story_skipped: ['at_s'],
  head_tracking_toggled: ['on'],
  immersive_toggled: ['on'],
  watch_mode_toggled: ['on'],
  help_opened: [],
  settings_opened: ['tab'],
  keyboard_shortcut_used: ['key'],
  recording_started: ['fallback', 'with_mic'],
  recording_failed: ['reason'],
  recording_saved: ['reason', 'seconds', 'format'],
  recording_cancelled: [],
  session_engaged: [],
  session_summary: ['seconds_active', 'gesture_count', 'features_used', 'worlds_visited', 'tracks_played', 'max_sources'],
  app_error: ['where', 'name'],
};

/** Keys that must never leave the browser, even if an event is later changed to list them by mistake. */
export const BANNED_KEYS = new Set(['message', 'stack', 'url', 'title', 'name_text', 'filename', 'value', 'landmarks', 'text', 'email']);

/** Super properties (sent with every event). */
export const SUPER_KEYS = ['page', 'app_version', 'entry_mode', 'input_mode', 'world', 'view', 'quality', 'has_extension'];

/** Camera / capture errors → a small fixed set, never the browser's message. */
export function reasonFromError(err) {
  const n = String(err?.name ?? err?.code ?? '').toLowerCase();
  if (/notallowed|permission|denied|securityerror/.test(n)) return 'denied';
  if (/notfound|devicesnotfound|overconstrained/.test(n)) return 'no_device';
  if (/notreadable|trackstart|inuse/.test(n)) return 'in_use';
  if (/abort/.test(n)) return 'aborted';
  if (/notsupported|unsupported/.test(n)) return 'unsupported';
  return 'other';
}

/** @param {unknown} v @param {number} max */
function cleanValue(v, max) {
  if (typeof v === 'string') return v.slice(0, max);
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 100) / 100 : undefined;
  if (typeof v === 'boolean') return v;
  if (Array.isArray(v)) return v.slice(0, 20).map((x) => (typeof x === 'string' ? x.slice(0, max) : undefined)).filter((x) => x !== undefined);
  return undefined;
}

/**
 * Checks an event against the catalogue. Returns the cleaned `{ name, props }`, or null when the event isn't known.
 * @param {string} name @param {Record<string, unknown>} [props] @param {number} [maxString]
 */
export function sanitize(name, props = {}, maxString = 64) {
  const allowed = EVENTS[/** @type {keyof typeof EVENTS} */ (name)];
  if (!allowed) return null;
  /** @type {Record<string, unknown>} */
  const out = {};
  for (const k of allowed) {
    if (BANNED_KEYS.has(k) || !(k in props)) continue;
    const v = cleanValue(props[k], maxString);
    if (v !== undefined) out[k] = v;
  }
  return { name, props: out };
}

/** Keeps only the allowed super-property keys. */
export function sanitizeSuper(props = {}, maxString = 64) {
  /** @type {Record<string, unknown>} */
  const out = {};
  for (const k of SUPER_KEYS) {
    if (!(k in props)) continue;
    const v = cleanValue(props[k], maxString);
    if (v !== undefined) out[k] = v;
  }
  return out;
}

/**
 * Whether analytics may send anything right now. Every call site goes through this, so a study run that starts
 * mid-session, or an opt-out, takes effect on the very next event.
 * @param {{ key?: string, dev?: boolean, enabledInDev?: boolean, debug?: boolean, optedOut?: boolean, dnt?: boolean, gpc?: boolean, studyRunning?: boolean }} s
 */
export function canTrack(s) {
  if (!s.key) return false;
  if (s.dev && !s.enabledInDev && !s.debug) return false;
  if (s.optedOut || s.dnt || s.gpc) return false;
  if (s.studyRunning) return false;
  return true;
}

/** Lets one key through at most once per `ms` (for sliders). */
export function createThrottle(ms, now = () => Date.now()) {
  const last = new Map();
  return (key) => {
    const t = now();
    const prev = last.get(key);
    if (prev !== undefined && t - prev < ms) return false;
    last.set(key, t);
    return true;
  };
}

/** Lets each key through only once (keyboard shortcuts). */
export function createOnce() {
  const seen = new Set();
  return (key) => (seen.has(key) ? false : (seen.add(key), true));
}

/**
 * Counts what happens during a session so it can be sent once at the end, instead of one event per frame.
 * Visible time only: the clock stops while the tab is hidden.
 */
export function createSession({ now = () => performance.now(), engagedAfterS = 120 } = {}) {
  let startedAt = null; // when the experience started (visible-time clock)
  let visibleSince = null;
  let activeMs = 0;
  let engaged = false;
  let gestures = 0;
  let firstGestureSent = false;
  let maxSources = 0;
  const features = new Set();
  const worlds = new Set();
  const tracks = new Set();

  const tick = () => {
    if (visibleSince !== null) {
      const t = now();
      activeMs += t - visibleSince;
      visibleSince = t;
    }
  };
  return {
    start() {
      if (startedAt !== null) return;
      startedAt = now();
      visibleSince = startedAt;
    },
    get started() { return startedAt !== null; },
    setVisible(on) {
      if (startedAt === null) return;
      tick();
      visibleSince = on ? now() : null;
    },
    /** Returns true exactly once, the first time the active time passes the threshold. */
    checkEngaged() {
      if (startedAt === null || engaged) return false;
      tick();
      if (activeMs >= engagedAfterS * 1000) { engaged = true; return true; }
      return false;
    },
    /** Returns `ms since start` for the first gesture only, otherwise null. */
    gesture(count = 1) {
      if (startedAt === null) return null;
      gestures += count;
      if (firstGestureSent) return null;
      firstGestureSent = true;
      return Math.round(now() - startedAt);
    },
    feature(name) { if (name) features.add(String(name)); },
    world(w) { if (w) worlds.add(String(w)); },
    track(i) { if (i !== undefined && i !== null) tracks.add(String(i)); },
    sources(n) { if (n > maxSources) maxSources = n; },
    summary() {
      tick();
      return {
        seconds_active: Math.round(activeMs / 1000),
        gesture_count: gestures,
        features_used: [...features].sort(),
        worlds_visited: worlds.size,
        tracks_played: tracks.size,
        max_sources: maxSources,
      };
    },
  };
}
