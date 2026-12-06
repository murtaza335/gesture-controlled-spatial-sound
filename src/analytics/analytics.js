// The only module that talks to PostHog (ANALYTICS_PLAN.md §1). Everything else calls `analytics.track(...)`.
// Anonymous, cookieless, no autocapture, no session replay. Camera video and audio never touch this file.
import { CONFIG } from '../config.js';
import { sanitize, sanitizeSuper, canTrack, createSession, createThrottle, createOnce } from './events.js';

const A = CONFIG.ANALYTICS;
const env = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : {};
const KEY = env.VITE_POSTHOG_KEY || '';
const UI_HOST = env.VITE_POSTHOG_UI_HOST || 'https://us.posthog.com';
const hasWindow = typeof window !== 'undefined';
const debug = hasWindow && new URLSearchParams(location.search).get('analytics') === 'debug';

let ph = null; // the posthog-js instance, once loaded
let loading = false;
let queue = []; // [fn(ph)] calls made before posthog-js loaded
let supers = {};
let studyCheck = () => false;
let page = 'unknown';
let engagedTimer = null;

const session = createSession({ engagedAfterS: A.ENGAGED_AFTER_S });
const paramThrottle = createThrottle(A.PARAM_THROTTLE_MS);
const shortcutOnce = createOnce();

function optedOut() {
  try { return hasWindow && localStorage.getItem(A.OPT_OUT_KEY) === '1'; } catch { return false; }
}

function enabled() {
  return canTrack({
    key: KEY,
    dev: !!env.DEV,
    enabledInDev: A.ENABLED_IN_DEV,
    debug,
    optedOut: optedOut(),
    dnt: hasWindow && navigator.doNotTrack === '1',
    gpc: hasWindow && navigator.globalPrivacyControl === true,
    studyRunning: !!studyCheck(),
  });
}

function run(fn) {
  if (ph) fn(ph);
  else if (queue.length < A.QUEUE_MAX) queue.push(fn);
}

async function load() {
  if (ph || loading || !enabled()) return;
  loading = true;
  try {
    const { default: posthog } = await import('posthog-js');
    posthog.init(KEY, {
      api_host: '/ingest',
      ui_host: UI_HOST,
      person_profiles: 'identified_only',
      persistence: 'localStorage',
      autocapture: false,
      capture_pageview: true,
      capture_pageleave: true,
      disable_session_recording: true,
      capture_exceptions: false,
      capture_heatmaps: false, // click positions are beyond "which features get used"
      respect_dnt: true,
      loaded: (p) => { if (debug) p.debug(); },
      // strip query strings and fragments from every address before it leaves the browser
      before_send: (event) => {
        const props = event?.properties;
        if (props) {
          for (const k of ['$current_url', '$referrer', '$pathname']) {
            if (typeof props[k] === 'string') props[k] = props[k].split(/[?#]/)[0];
          }
        }
        return event;
      },
    });
    ph = posthog;
    const pending = queue;
    queue = [];
    for (const fn of pending) fn(ph);
  } catch (err) {
    // blocked or offline: analytics is optional, so the app carries on
    if (debug) console.info('[analytics] could not load', err);
    queue = [];
  } finally {
    loading = false;
  }
}

function send(name, props) {
  const e = sanitize(name, props, A.MAX_STRING);
  if (!e) { if (debug) console.info('[analytics] dropped unknown event', name); return false; }
  if (!enabled()) return false;
  if (debug) console.info('[analytics]', e.name, e.props);
  run((p) => p.capture(e.name, e.props));
  return true;
}

export const analytics = {
  /** Call once per page. @param {{ page: 'landing' | 'studio', isStudyRunning?: () => boolean }} o */
  init(o) {
    page = o.page;
    if (o.isStudyRunning) studyCheck = o.isStudyRunning;
    supers = sanitizeSuper({ page, app_version: env.VITE_APP_VERSION });
    if (!enabled()) return;
    // load after first paint so it never slows the page
    const go = () => load().then(() => this.setSuper({}));
    if (hasWindow && 'requestIdleCallback' in window) requestIdleCallback(go, { timeout: 3000 });
    else setTimeout(go, 800);
    if (hasWindow) this._listen();
  },

  /** Sends one allow-listed event. Returns true if it was sent or queued. */
  track(name, props) {
    // anything counted for the session summary, even when this event itself is a repeat
    return send(name, props);
  },

  /** Updates the properties sent with every event. */
  setSuper(props) {
    supers = { ...supers, ...sanitizeSuper(props, A.MAX_STRING) };
    run((p) => p.register(supers));
  },

  /** Slider-style event: at most one per parameter per window. */
  trackParam(param, via) {
    if (!paramThrottle(param)) return false;
    session.feature('param:' + param);
    return send('param_adjusted', { param, via });
  },

  /** Keyboard shortcut: once per key per session. */
  trackShortcut(key) {
    if (A.SHORTCUT_ONCE && !shortcutOnce(key)) return false;
    return send('keyboard_shortcut_used', { key });
  },

  /** The visitor pressed Start. Begins the session clock. */
  sessionStarted(props) {
    session.start();
    send('experience_started', props);
    clearInterval(engagedTimer);
    engagedTimer = setInterval(() => {
      if (document.visibilityState === 'visible' && session.checkEngaged()) {
        send('session_engaged', {});
        clearInterval(engagedTimer);
      }
    }, 5000);
  },

  /** Called by the main loop for each recognised gesture. Only the first one becomes an event. */
  gesture(name) {
    const ms = session.gesture();
    if (ms !== null) send('first_gesture_detected', { gesture: name, ms_since_start: ms });
  },
  feature: (name) => session.feature(name),
  world: (w) => session.world(w),
  trackPlayed: (i) => session.track(i),
  sources: (n) => session.sources(n),

  optOut() {
    try { localStorage.setItem(A.OPT_OUT_KEY, '1'); } catch { /* storage blocked */ }
    if (ph) ph.opt_out_capturing?.();
  },
  optIn() {
    try { localStorage.removeItem(A.OPT_OUT_KEY); } catch { /* storage blocked */ }
    if (ph) ph.opt_in_capturing?.();
    else this.init({ page });
  },
  isOptedOut: optedOut,

  /** Sends the session summary (once per call). Used when the page is hidden or closed. */
  flush() {
    if (!session.started) return;
    const s = session.summary();
    if (s.seconds_active < 1) return;
    const e = sanitize('session_summary', s, A.MAX_STRING);
    if (e && enabled() && ph) ph.capture(e.name, e.props, { transport: 'sendBeacon' });
  },

  _listening: false,
  _listen() {
    if (this._listening) return;
    this._listening = true;
    document.addEventListener('visibilitychange', () => {
      const vis = document.visibilityState === 'visible';
      session.setVisible(vis);
      if (!vis) analytics.flush();
    });
    addEventListener('pagehide', () => analytics.flush());
    // a real 'error' carries a message and stack that could hold URLs, so only its class name is sent
    addEventListener('error', (e) => send('app_error', { where: 'window', name: e.error?.name ?? 'Error' }));
    addEventListener('unhandledrejection', (e) => send('app_error', { where: 'promise', name: e.reason?.name ?? 'Rejection' }));
  },
};
