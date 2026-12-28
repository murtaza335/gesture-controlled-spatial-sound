// ============================================================================
// main.js: the conductor. It creates every part of the studio, connects them and runs the loop.
//
// CONTENTS (search for "SECTION 4" and so on to jump there)
//    1. IMPORTS
//    2. SETUP AND SHARED VARIABLES
//    3. CAMERA HELPERS
//    4. ACTIONS (what every button and shortcut does)
//    5. CREATE THE PARTS AND CONNECT THEM
//    6. 3D SCENE
//    7. MOUSE CONTROL IN THE 3D VIEW
//    8. SMALL HELPERS
//    9. START THE APP
//   10. MAIN LOOP (the heart of the app)
//   11. FINAL WIRING
// ============================================================================

// ============================================================================
// SECTION 1: IMPORTS
// Every module this file connects. The CSS order matters: later files override earlier ones.
// ============================================================================
import { inject } from '@vercel/analytics';
inject();
import './ui/layout.css';
import './ui/dj.css';
import './ui/retro.css';
import { CONFIG } from './config.js';
import { store } from './state/store.js';
import { engine } from './audio/engine.js';
import { createTabBridge } from './audio/tabBridge.js';
import { startLiveCapture, startTabCapture, describeCaptureError, isLiveCaptureSupported, liveEchoRisks } from './audio/liveCapture.js';
import { startCamera, stopCamera } from './input/camera.js';
import { cameraStatus, probeCamera } from './input/cameraStatus.js';
import { createHandTracker } from './input/workerTracker.js'; // tracking in a Web Worker, falls back to the in-page tracker
import { createMouseSimulator } from './input/mouseSimulator.js';
import { HandSmoother } from './filters/oneEuroFilter.js';
import { handScale, palmCenter } from './gestures/features.js';
import { createRecognizer } from './gestures/recognizer.js';
import { createController } from './controller/controller.js';
import { createStage } from './visuals/stage2d.js';
import { createOverlay } from './visuals/overlay2d.js';
import { createScope } from './visuals/scope.js';
import { createScene3d } from './visuals/scene3d.js';
import { createCalibration, loadCalibration, saveCalibration, clearCalibration } from './gestures/calibration.js';
import { createUI } from './ui/ui.js';
import { createDemoHud } from './ui/demoHud.js';
import { createRecorder, formatElapsed, formatLabel, isRecordingSupported, hasTabCapture } from './record/recorder.js';
import { createStageCapture } from './record/stageCapture.js';
import { createDebug } from './ui/debug.js';
import { installKeyboard } from './ui/keyboard.js';
import { createEarcons } from './audio/earcons.js';
import { createAccessibility } from './ui/accessibility.js';
import { createLogger } from './study/logger.js';
import { resetExperience } from './state/resetExperience.js';
import { defaults as djDefaults } from './state/djSettings.js';
import { createEntryCard } from './ui/entryCard.js';
import { needsCamera } from './mapping/entryMode.js';
import { pickInputSource, createNoHandNudge, MOUSE_HOLD_MS } from './mapping/inputSource.js';
import { createCoach } from './ui/coach.js';
import { screenToRay, pickSound, pointOnSphere } from './mapping/picking.js';
import { fovFor } from './mapping/viewPose.js';
import { createTaskRunner } from './study/taskRunner.js';
import { createLocalizationTest } from './study/localizationTest.js';
import { createStudyUI } from './ui/studyPanel.js';
import { handToSpherical } from './mapping/handToAudio.js';
import { enableHead, disableHead, requestInput } from './mapping/trackingMode.js';
import { createHeadIntro, introSeen } from './ui/headIntro.js';
import { resolveView } from './mapping/viewPose.js';
import { isNeutral } from './mapping/headPose.js';
import { createQualityGovernor, settingsFor, startTierFor } from './visuals/qualityGovernor.js';
import { targetFps, createFrameGate } from './perf/frameBudget.js';
import { createWorldFade } from './visuals/worldFade.js';
import { presetById, resolvePreset } from './presets.js';
import { createStory, storySeen, markStorySeen, STORY_TRACK } from './story/storyRunner.js';
import { createStoryOffer } from './ui/storyOffer.js';
import { createDj } from './dj/djController.js';
import { transportFeature } from './dj/transportFeature.js';
import { visFeature } from './dj/visFeature.js';
import { legendFeature } from './dj/legendFeature.js';
import { spinFeature } from './dj/spinFeature.js';
import { roomFeature } from './dj/roomFeature.js';
import { mixerFeature } from './dj/mixerFeature.js';
import { createToolPanels, TOOLS } from './ui/toolPanels.js';
import { createToneFlyout } from './ui/toneFlyout.js';
import { createWatchMode } from './ui/watchMode.js';
import { speakersNeed } from './ui/links.js';
import { createTour } from './ui/tour.js';
import { initFitScreen } from './ui/fitScreen.js';
import { analytics } from './analytics/analytics.js';
import { reasonFromError } from './analytics/events.js';

// ============================================================================
// SECTION 2: SETUP AND SHARED VARIABLES
// Page elements, the 2D stage, hand smoothing and gesture recognition, and the
// variables that change while the app runs (tracker, hasCamera, view...).
// ============================================================================
const $ = (id) => document.getElementById(id);
const startEl = $('start');
const appEl = $('app');
initFitScreen(appEl);
analytics.init({ page: 'studio', isStudyRunning: () => !!store.state.study?.running });
const anaOpt = $('anaOpt'); // Setup → Privacy: the choice is kept on this device and survives "reset experience"
if (anaOpt) {
  anaOpt.checked = !analytics.isOptedOut();
  anaOpt.addEventListener('change', () => (anaOpt.checked ? analytics.optIn() : analytics.optOut()));
}
const videoEl = $('video');

const stage = createStage($('stage'));
const overlay = createOverlay($('overlay'));
const mouse = createMouseSimulator($('stage'), () => stage.plotRect());
// per-frame cost figures for the debug panel (D); smoothed so the readout is steady
const cpu = { audioMs: 0, draw2dMs: 0, draw3dMs: 0, drawCalls: 0, triangles: 0, panners: 0, tier: 'high' };
const WORLD_NAMES = { dj: 'DJ Space', lake: 'Still Lake', hall: 'Stone Hall' };
const WORLD_ORDER = ['dj', 'lake', 'hall']; // the order N cycles in
const DEMO_TRACK_COUNT = 4; // the built-in tracks (engine.init); anything after them was added by the visitor
const worldFade = createWorldFade(); // places change by fading to dark and back
let afterWorld = null; // a preset's output and room echo, applied when its place has arrived
let storyLocked = false; // while First Night runs, the track and the place can't be changed (the script needs the lake)
const storyBlocked = () => {
  if (!storyLocked) return false;
  ui.toast('Press Esc to leave First Night first', { warn: true, ms: 1800 });
  return true;
};
const fadeEl = document.createElement('div');
fadeEl.className = 's3-fade';
document.getElementById('scene3d').parentElement.append(fadeEl);
const governor = createQualityGovernor({ start: startTierFor({ cores: navigator.hardwareConcurrency, memory: navigator.deviceMemory }) }); // trims visual detail when frames get slow, restores it when they are calm
const ease = (cur, v) => cur + (v - cur) * 0.1;
const DEFAULT_MAP = { ...CONFIG.MAP };
const calibration = createCalibration();
const savedCal = loadCalibration(CONFIG.STORAGE_KEY);
if (savedCal) Object.assign(CONFIG.MAP, savedCal);
const smoother = new HandSmoother(CONFIG.SMOOTH, CONFIG.SMOOTH_DEPTH);
const recognizer = createRecognizer(CONFIG);
const debug = createDebug($('debug'));

// Hand tracking: both stay empty/false until the camera is switched on.
let tracker = null;
let hasCamera = false;

// Optional head-tracking add-on: loaded on demand, owns the camera while it is on.
let headAddon = null;
let headBusy = false;
let headRestore = 'mouse';
let immersivePrev = null; // what to restore when leaving immersive mode
let immersiveFs = false;
let watchPrev = null; // what to restore when leaving Watch mode
let watchFs = false;
let lastPanelUse = -Infinity; // look to listen stays quiet for a while after panel use
const headSim = new URLSearchParams(location.search).has('headsim'); // test without a camera: Q / E turn a fake head

// Look-around: the picture and the ears are both derived from head pose + this manual offset (mapping/viewPose.js).
const look = { yaw: 0, pitch: 0 }; // set by dragging empty space in the inside view
const reducedMotion = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
let insideT = 0; // 0 = outside view, 1 = inside view (eased)
let view = resolveView({ cfg: CONFIG.HEAD.VIEW });
let listenerWasNeutral = true;
const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

// ============================================================================
// SECTION 3: CAMERA HELPERS
// Start the camera when a feature needs it, and keep the toolbar camera button up to date.
// ============================================================================
async function ensureCamera() {
  if (videoEl.srcObject) return true;
  try {
    await startCamera(videoEl);
    analytics.track('camera_started', { context: 'addon' });
    return true;
  } catch (err) {
    analytics.track('camera_failed', { context: 'addon', reason: reasonFromError(err) });
    ui.toast(err.code ? err.message : 'Camera could not start.', { warn: true, ms: 6000 });
    return false;
  }
}

// ---------- camera button (toolbar): shows if a camera is available / in use, and turns it on or off ----------
let camBusy = false;
let camProbe = { supported: !!navigator.mediaDevices?.getUserMedia, hasDevice: null, permission: null };
const camBtn = $('btnCam');
function renderCam() {
  if (!camBtn) return;
  const s = cameraStatus({ ...camProbe, on: !!videoEl.srcObject?.active, busy: camBusy, use: store.state.head.enabled ? 'head' : 'hands' });
  camBtn.dataset.state = s.state;
  camBtn.title = s.title;
  camBtn.setAttribute('aria-pressed', String(s.state === 'on'));
  camBtn.setAttribute('aria-label', `${s.label}. ${s.title}`);
  camBtn.disabled = !s.canToggle;
  $('camLbl').textContent = s.label;
}
async function refreshCam() {
  camProbe = await probeCamera();
  renderCam();
}

// ============================================================================
// SECTION 4: ACTIONS (what every button and shortcut does)
// ui.js and keyboard.js call these. Most follow the same steps:
//   1. check it is allowed   2. tell the engine (or another module)
//   3. save with store.set   4. show a short message (toast)
// To find one, search for "ACTIONS:" or for its name, e.g. "togglePlay".
// ============================================================================
/** The button on "needs 3D" messages: turns the 3D room back on (the person then tries again). */
const needs3d = { label: 'Turn on 3D', onClick: () => actions.setQuality('high') };
const needs3dCard = { title: '3D is off', icon: 'cube' };
const actions = {
  // ---------- ACTIONS: pick a sound ----------
  focus: (id) => {
    lastPanelUse = performance.now();
    controller.focus(id);
  },

  // ---------- ACTIONS: recording (see RECORDING_PLAN.md) ----------
  async toggleRecord() {
    const phase = store.state.recording.phase;
    if (phase === 'picking') return;
    if (phase === 'countdown') return actions.cancelCountdown();
    if (phase === 'recording') return recorder.stop();
    if (store.state.live.on) {
      ui.toast('Recording is off while you listen to a tab', { warn: true });
      return;
    }
    if (store.state.study.running || document.querySelector('.sus-row')) {
      ui.toast('Recording is off during study runs', { warn: true });
      return;
    }
    if (!isRecordingSupported()) {
      ui.toast("This browser can't record the tab. Try Chrome or Firefox.", { warn: true });
      return;
    }
    const useFallback = !hasTabCapture() || fallbackOffered;
    fallbackOffered = false;
    if (useFallback) ui.toast('Recording the stage only (no tab picker)', { ms: 2500 });
    store.set({ recording: { phase: 'picking', count: CONFIG.RECORD.COUNTDOWN_S, time: '00:00' } });
    try {
      const recOpts = ui.recordOptions();
      await recorder.start({ ...recOpts, ...(useFallback ? { videoSource: () => stageCapture.start() } : {}) });
      analytics.track('recording_started', { fallback: !!useFallback, with_mic: !!recOpts?.withMic });
      recStartedAt = performance.now();
      analytics.feature('record');
    } catch (err) {
      analytics.track('recording_failed', { reason: reasonFromError(err) === 'denied' || reasonFromError(err) === 'aborted' ? 'denied' : 'error' });
      stageCapture.stop();
      store.set({ recording: { phase: 'idle', count: 0, time: '00:00' } });
      const denied = err?.name === 'NotAllowedError' || err?.name === 'AbortError';
      if (denied && !useFallback) {
        fallbackOffered = true;
        ui.toast("Recording needs screen-capture permission. Pick 'This tab', or press R again to record the stage only.", { warn: true, ms: 7000 });
      } else {
        ui.toast(`Couldn't start recording: ${err?.message ?? err}`, { warn: true, ms: 5000 });
      }
      return;
    }
    // Footage is already rolling, so the countdown becomes the video's title card.
    let count = CONFIG.RECORD.COUNTDOWN_S;
    store.set({ recording: { phase: 'countdown', count, time: '00:00' } });
    countdownTimer = setInterval(() => {
      count -= 1;
      if (count > 0) {
        store.set({ recording: { ...store.state.recording, count } });
      } else {
        clearInterval(countdownTimer);
        countdownTimer = null;
        if (recorder.state === 'recording') {
          store.set({ recording: { ...store.state.recording, phase: 'recording' } });
          ui.toast('Recording. Press R to stop', { ms: 2000, tip: 'record' });
        }
      }
    }, 1000);
  },
  cancelCountdown() {
    if (store.state.recording.phase !== 'countdown') return;
    clearInterval(countdownTimer);
    countdownTimer = null;
    recorder.cancel();
  },
  setMicGain: (v) => recorder.setMicGain(v),

  // ---------- ACTIONS: play / pause and sound output ----------
  async togglePlay() {
    const playing = await engine.togglePlay();
    store.set({ playing });
    ui.toast(playing ? 'Playing' : 'Paused', { ms: 1200 });
  },
  setSpatialMode(mode) {
    engine.setSpatialMode(mode);
    store.set({ spatialMode: mode });
    analytics.track('spatial_mode_changed', { mode });
    ui.toast(mode === 'hrtf' ? 'Headphones (3D): sounds all around you' : 'Plain stereo: left and right only', { ms: 1800, tip: 'spatial' });
  },
  /** Orbs (each sound from its own spot) or Speakers (the club's six speakers). Speakers need the club world and 3D sound. */
  setOutput(mode) {
    if (mode === store.state.outputMode) return;
    if (mode === 'speakers') {
      if (store.state.study.running) { ui.toast('Speakers are off during study runs', { warn: true }); store.set({ outputMode: 'orbs' }); return; }
      // connected: rather than refuse, bring along what the club speakers need (3D sound and the club)
      const need = speakersNeed(store.state);
      if (need) {
        ui.toast(`The club speakers need ${need.join(' and ')}: switching`, { ms: 2200 });
        if (store.state.spatialMode !== 'hrtf') actions.setSpatialMode('hrtf');
        if (store.state.world !== 'dj') {
          afterWorld = () => actions.setOutput('speakers');
          actions.setWorld('dj');
          if (store.state.world !== 'dj' && !worldFade.busy) afterWorld = null; // the change was blocked (First Night)
          return;
        }
      }
    }
    engine.setOutput(mode);
    store.set({ outputMode: mode });
    analytics.track('output_changed', { mode });
    ui.toast(mode === 'speakers' ? 'Speakers: sound comes from the club speakers' : 'Orbs: each sound comes from its own spot', { ms: 1800, tip: mode === 'speakers' ? 'output' : null });
  },
  toggleOutput() {
    actions.setOutput(store.state.outputMode === 'orbs' ? 'speakers' : 'orbs');
  },
  toggleSpatial() {
    actions.setSpatialMode(store.state.spatialMode === 'hrtf' ? 'stereo' : 'hrtf');
  },

  // ---------- ACTIONS: mouse or camera (hands) ----------
  setInputMode(mode, { silent = false } = {}) {
    if (mode === 'camera' && !hasCamera) {
      // choosing Hands with the camera off simply turns the camera on (same as the toolbar button)
      ui.setSeg(ui.els.inputSeg, store.state.inputMode); // shows Hands once the camera is really running
      actions.startHands('settings');
      return;
    }
    controllerReset();
    let headPaused = false;
    if (mode === 'camera' && headAddon?.enabled) {
      // hand gestures and head tracking can't share the camera: the add-on steps aside
      const r = requestInput({ headOn: true, mode });
      if (r.turnHeadOff) {
        headAddon.disable(performance.now());
        headPaused = true;
      }
    }
    mouse.setEnabled(true); // the mouse always works, also with hand control on
    handSrc = 'camera';
    store.set({ inputMode: mode });
    ui.els.camCard.classList.toggle('hidden', false);
    if (silent) return;
    if (mode === 'camera') {
      ui.toast(
        `Hold up your right hand and pinch a ball to grab it. Swipe to change track. The mouse still works.${headPaused ? ' Head tracking is off now, because hands need the camera.' : ''}`,
        { ms: 8000, card: { title: 'Hands on', icon: 'hand' } },
      );
    } else {
      ui.toast('Mouse: drag a ball to move it. Scroll over it to bring it nearer or farther.', { ms: 3500 }); // a quick note: the mouse needs no introduction
    }
  },
  /** Camera on + hand tracking (toolbar button, Setup → Hands, the M key). Reuses the camera if head tracking has it. */
  async startHands(context = 'toolbar') {
    if (camBusy) return false;
    camBusy = true;
    renderCam();
    ui.toast('Starting the camera… allow it if the browser asks.', { ms: 2500 });
    try {
      if (!videoEl.srcObject?.active) await startCamera(videoEl);
      tracker ??= await createHandTracker(videoEl);
      hasCamera = true;
      analytics.track('camera_started', { context });
      actions.setInputMode('camera');
      return true;
    } catch (err) {
      console.warn(err);
      analytics.track('camera_failed', { context, reason: reasonFromError(err) });
      if (!store.state.head.enabled) stopCamera(videoEl);
      tracker = null;
      hasCamera = false;
      ui.toast(`${err.code ? err.message : 'The camera could not start.'} You can keep using the mouse.`, { warn: true, ms: 9000, card: { title: 'Camera problem', icon: 'camera' } });
      return false;
    } finally {
      camBusy = false;
      await refreshCam();
    }
  },
  /** Toolbar camera button: off → on starts the camera and hand tracking; on → off releases the camera and goes to mouse. */
  async toggleCamera() {
    if (camBusy) return;
    if (videoEl.srcObject?.active) {
      const headWasOn = store.state.head.enabled;
      if (headWasOn) await actions.setHeadTracking(false, { silent: true }); // head tracking shares the camera
      actions.setInputMode('mouse', { silent: true });
      tracker?.close?.();
      tracker = null;
      hasCamera = false;
      stopCamera(videoEl);
      ui.toast(`Camera off${headWasOn ? ': head tracking and hand control stopped' : ''}. Use the mouse: drag a ball to move it.`, { ms: 3500 });
      renderCam();
      return;
    }
    await actions.startHands('toolbar');
  },
  toggleInput() {
    actions.setInputMode(store.state.inputMode === 'mouse' ? 'camera' : 'mouse');
  },

  // ---------- ACTIONS: DJ shortcuts and tool panels ----------
  // Each one records usage, then hands the work to a feature in src/dj/.
  skip: (delta) => { analytics.track('dj_action_used', { action: 'skip' }); analytics.feature('dj:skip'); return dj.f.transport?.skip(delta); },
  nudgeSpeed: (dir) => { analytics.track('dj_action_used', { action: 'nudge_speed' }); analytics.feature('dj:speed'); return dj.f.transport?.nudgeSpeed(dir); },
  toggleSpin: () => { analytics.track('dj_action_used', { action: 'spin_toggle' }); analytics.feature('dj:spin'); return dj.f.spin?.toggle(); },
  openMixer: () => { analytics.track('dj_tool_opened', { tool: 'mixer' }); analytics.feature('dj:mixer'); return dj.openTab('mixer'); },
  startTour: () => { analytics.track('tour_started'); ui.resetTips(); return tour.start({ force: true }); }, // the tour also brings the first-time tips back
  openTool: (i) => { analytics.track('dj_tool_opened', { tool: TOOLS[i]?.id ?? 'none' }); analytics.feature('tool:' + (TOOLS[i]?.id ?? 'none')); return tools.open(TOOLS[i]?.id ?? null); },
  killBand: (band) => { analytics.track('dj_action_used', { action: 'kill_band' }); analytics.feature('dj:kill'); return dj.f.mixer?.kill(band); },
  cloneFocused: () => { analytics.track('dj_action_used', { action: 'clone' }); analytics.feature('clone'); return controller.cloneSource(); },
  removeFocused: () => { analytics.track('dj_action_used', { action: 'remove' }); return controller.removeSource(); },

  // ---------- ACTIONS: debug panel (D) ----------
  toggleDebug() {
    const on = !store.state.debug;
    store.set({ debug: on });
    debug.toggle(on);
  },

  // ---------- ACTIONS: tracks ----------
  setTrack(i, { silent = false } = {}) {
    if (storyBlocked()) return;
    controller.reset();
    const sources = engine.loadTrack(i, { silent });
    if (store.state.live.on && !engine.isLive) {
      // choosing a normal track ended the tab sharing (the engine did that), so the app says so
      store.set({ live: { on: false, hear: false }, tracks: engine.tracks.map((t) => ({ name: t.name })) });
      ui.toast('Stopped listening to the tab', { ms: 2000 });
    }
    store.set({ trackIndex: i, sources, focusedSourceId: sources[0]?.id ?? 0, grabbedSourceId: null });
    dj.onTrack(engine.tracks[i].name, i);
    // never the track's name (an uploaded file or a tab title is private); only the kind, and the index of built-in tracks
    const kind = engine.isLive ? 'live' : i < DEMO_TRACK_COUNT ? 'demo' : 'upload';
    if (store.state.started) analytics.track('track_changed', kind === 'demo' ? { track_kind: kind, track_index: i } : { track_kind: kind });
    analytics.trackPlayed(kind === 'demo' ? i : kind);
    analytics.sources(sources.length);
  },
  changeTrack(delta) {
    const n = store.state.tracks.length;
    if (n < 2) return;
    const i = (store.state.trackIndex + delta + n) % n;
    actions.setTrack(i);
    const name = store.state.tracks[i].name;
    ui.toast(`♪ ${name}`, { ms: 1800 });
    a11y.track(name);
    logger.log('track_change', { extra: { name } });
  },

  // ---------- ACTIONS: head tracking ----------
  async setHeadTracking(on, { silent = false } = {}) {
    if (headBusy || !store.state.started || on === store.state.head.enabled) return;
    if (on) {
      if (store.state.study.running) {
        ui.toast('Head tracking is off during study runs', { warn: true });
        return;
      }
      headBusy = true;
      try {
        headAddon ??= (await import('./addons/headTracking.js')).createHeadTracking({
          store,
          engine,
          ensureCamera,
          toast: (m, o) => ui.toast(m, o),
          isBusy: (now) => controller.grabbing || controller.adjusting || store.state.study.running || now - lastPanelUse < CONFIG.HEAD.ATTENTION.HOLD_AFTER_PANEL_MS,
          focusSource: (id) => controller.focus(id),
          getLook: () => view.look,
        });
        store.set({ head: { ...store.state.head, simulate: headSim } });
        if (!(await headAddon.enable({ simulate: headSim, videoEl }))) return;
        const next = enableHead({ inputMode: store.state.inputMode });
        headRestore = next.restore;
        controllerReset();
        mouse.setEnabled(true);
        store.set({ inputMode: next.inputMode });
        ui.els.camCard.classList.remove('hidden');
        ui.toast(`Turn your head and the sound turns with you. Move balls with the mouse.${next.restore === 'camera' ? ' Hand gestures are paused while head tracking has the camera.' : ''}`, { ms: 8000, card: { title: 'Head tracking on', icon: 'head' } });
        analytics.track('head_tracking_toggled', { on: true });
        analytics.feature('head_tracking');
      } catch (err) {
        console.warn(err);
        ui.toast('Head tracking could not be loaded.', { warn: true });
      } finally {
        headBusy = false;
      }
    } else {
      if (store.state.immersive) await actions.setImmersive(false); // immersive mode needs head tracking
      headAddon.disable(performance.now());
      const next = disableHead({ restore: headRestore, hasHandTracker: !!tracker });
      actions.setInputMode(next.inputMode, { silent: true });
      if (!silent) ui.toast(next.inputMode === 'camera' ? 'Head tracking off. Hands are back: pinch a ball to grab it.' : 'Head tracking off. Drag a ball with the mouse to move it.', { ms: 3500 });
      analytics.track('head_tracking_toggled', { on: false });
    }
  },
  async toggleHead() {
    const turningOn = !store.state.head.enabled;
    await actions.setHeadTracking(turningOn);
    // first time: a short guided introduction
    if (turningOn && store.state.head.enabled && !introSeen() && !store.state.immersive) headIntro.start();
  },
  async replayIntro() {
    if (!store.state.head.enabled) await actions.setHeadTracking(true);
    if (store.state.head.enabled) headIntro.start();
  },
  stopIntro() {
    headIntro.stop();
  },

  // ---------- ACTIONS: inside view and immersive mode ----------
  setInside(on) {
    if (on && store.state.quality === 'low') {
      ui.toast('The inside view needs the 3D room, which is off right now (Light mode).', { warn: true, ms: 8000, action: needs3d, card: needs3dCard });
      ui.setSeg($('camSeg'), 'outside');
      return;
    }
    if (on && !scene3) {
      ui.toast('3D view is not available on this device', { warn: true });
      ui.setSeg($('camSeg'), 'outside');
      return;
    }
    store.set({ head: { ...store.state.head, inside: on }, view: on ? '3d' : store.state.view });
  },
  /** mode: 'head' (turn your head) | 'hands' (grab with hands) | 'mouse' (no camera). Head and Hands fall back to mouse. */
  async setImmersive(on, mode = 'head', { offer = true } = {}) {
    if (on === store.state.immersive) return;
    if (on) {
      if (store.state.study.running) {
        ui.toast('Immersive mode is off during study runs', { warn: true });
        return;
      }
      const headWasOn = store.state.head.enabled;
      let entry = mode;
      if (entry === 'head' && !headWasOn) await actions.setHeadTracking(true);
      if (entry === 'head' && !store.state.head.enabled) {
        entry = 'mouse'; // camera refused or model failed (the reason was already shown): offer mouse only instead of refusing
        ui.toast('No head tracking: using mouse only', { warn: true, ms: 3000 });
      }
      if (entry === 'hands' && store.state.inputMode !== 'camera') {
        await actions.setInputMode('camera');
        if (store.state.inputMode !== 'camera') entry = 'mouse';
      }
      const h = store.state.head;
      immersivePrev = { view: store.state.view, inside: h.inside, attention: h.attention, room: store.state.room, headWasOn };
      actions.setInside(true);
      if (h.enabled && !h.attention) headAddon.setAttention(true);
      if (store.state.room === 0) actions.setRoom(CONFIG.HEAD.ROOM.IMMERSIVE);
      appEl.classList.add('immersive');
      store.set({ immersive: true });
      analytics.setSuper({ entry_mode: entry });
      analytics.track('immersive_toggled', { on: true });
      analytics.feature('immersive');
      engine.setLimiter(true);
      const hud = $('immHud');
      hud.querySelector('span').textContent = entry === 'head' ? 'Immersive: turn your head, or drag a sound with the mouse. Press I to exit.' : entry === 'hands' ? 'Immersive: grab sounds with your hands, drag empty space to look. Press I to exit.' : 'Immersive: drag a sound to move it, drag empty space to look, wheel = distance. Press I to exit.';
      hud.classList.remove('show');
      void hud.offsetWidth;
      hud.classList.add('show');
      try {
        await document.documentElement.requestFullscreen?.();
        immersiveFs = !!document.fullscreenElement;
      } catch {
        immersiveFs = false; // still immersive, just not full screen
      }
      // First Night is offered once, the first time someone steps inside, and never on top of the head tracking intro
      if (offer && !storySeen() && !headIntro.active && !story.running) {
        markStorySeen();
        analytics.track('story_offered');
        if (await storyOffer.ask()) actions.startStory();
      }
    } else {
      story.skip();
      const p = immersivePrev;
      appEl.classList.remove('immersive');
      store.set({ immersive: false });
      analytics.track('immersive_toggled', { on: false });
      engine.setLimiter(false);
      if (immersiveFs && document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
      immersiveFs = false;
      if (p) {
        if (store.state.head.enabled) headAddon.setAttention(p.attention);
        store.set({ head: { ...store.state.head, inside: p.inside }, view: p.view });
        actions.setRoom(p.room);
      }
      immersivePrev = null;
      if (p && !p.headWasOn && store.state.head.enabled) await actions.setHeadTracking(false); // we turned it on, so we turn it off
    }
  },

  // ---------- ACTIONS: First Night (the guided story) ----------
  /** Plays First Night (steps inside first if needed). */
  async startStory() {
    if (story.running) return;
    if (!store.state.immersive) {
      const mode = await entryCard.ask();
      if (!mode) return;
      await actions.setImmersive(true, mode, { offer: false });
      if (!store.state.immersive) return;
    }
    storyStartedAt = performance.now();
    analytics.track('story_started');
    analytics.feature('story');
    story.begin(performance.now());
  },
  /** Esc: skips the story if one is running; true when it did (so the same press does not also leave full screen). */
  skipStory() {
    return story.skip();
  },

  // ---------- ACTIONS: Watch mode ----------
  /** Watch mode: the 3D room fills the screen, everything else steps aside, one island of controls fades when idle. */
  async setWatch(on) {
    on = !!on;
    if (on === store.state.watch) return;
    if (on) {
      if (store.state.study.running) return ui.toast('Watch mode is off during study runs', { warn: true });
      if (store.state.immersive) await actions.setImmersive(false);
      if (!scene3) return ui.toast("Watch mode needs the 3D room, which this browser can't show.", { warn: true });
      if (store.state.quality !== 'high') return ui.toast('Watch mode needs the 3D room, which is off right now (Light mode).', { warn: true, ms: 8000, action: needs3d, card: needs3dCard });
      watchPrev = { view: store.state.view };
      ui.showSettings(false);
      ui.showHelp(false);
      appEl.classList.add('watch');
      store.set({ watch: true, view: '3d' });
      ui.toast(null, { tip: 'watch' });
      analytics.track('watch_mode_toggled', { on: true });
      analytics.feature('watch');
      watchMode.show(true);
      try {
        await document.documentElement.requestFullscreen?.();
        watchFs = !!document.fullscreenElement;
      } catch {
        watchFs = false; // still Watch mode, just inside the window
      }
    } else {
      appEl.classList.remove('watch');
      analytics.track('watch_mode_toggled', { on: false });
      watchMode.show(false);
      store.set({ watch: false, view: watchPrev?.view ?? store.state.view });
      if (watchFs && document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
      watchFs = false;
      watchPrev = null;
    }
  },
  /** The Watch button and F. From immersive mode it simply steps back out. */
  toggleWatch() { return store.state.immersive ? actions.setImmersive(false) : actions.setWatch(!store.state.watch); },
  async toggleImmersive() {
    if (store.state.immersive) return actions.setImmersive(false);
    if (store.state.study.running) return actions.setImmersive(true); // shows the study message
    const mode = await entryCard.ask();
    if (mode) return actions.setImmersive(true, mode);
  },

  // ---------- ACTIONS: 3D worlds, room echo and original sound ----------
  /** Changes the place. In the 3D view it fades to dark and back; `instant` (or reduced motion, or no 3D) cuts. */
  setWorld(w, { instant = false } = {}) {
    if (w === store.state.world && !worldFade.busy) return;
    if (storyBlocked()) return;
    const canFade = !instant && !reducedMotion && scene3 && store.state.quality === 'high' && store.state.started;
    if (canFade) worldFade.request(w, performance.now());
    else {
      worldFade.cancel();
      fadeEl.style.opacity = '0';
      actions.applyWorld(w);
    }
  },
  /**
   * A whole scene in one go (src/presets.js): music, place, then output and room echo. The output has to wait for the
   * place (the speakers only exist in the club, and the place changes after a short fade).
   */
  applyPreset(id) {
    const preset = presetById(id);
    if (!preset) return;
    const plan = resolvePreset(preset, store.state.tracks, { spatialMode: store.state.spatialMode, studyRunning: !!store.state.study.running });
    if (plan.trackIndex !== null && plan.trackIndex !== store.state.trackIndex) actions.setTrack(plan.trackIndex);
    afterWorld = () => {
      actions.setOutput(plan.output);
      actions.setRoom(plan.room);
    };
    if (plan.world === store.state.world && !worldFade.busy) {
      const run = afterWorld;
      afterWorld = null;
      run();
    } else actions.setWorld(plan.world);
    ui.toast([`${preset.label}`, ...plan.notes].join(' · '), { ms: 2200 });
    ui.toast(null, { tip: 'preset' });
    analytics.track('preset_applied', { preset_id: id });
    analytics.feature('preset');
  },
  /** The change itself (picture, room sound and the rules that depend on the world). */
  applyWorld(w) {
    if (w === store.state.world) {
      // (a preset asked for the place we are already in)
      if (afterWorld) { const run = afterWorld; afterWorld = null; run(); }
      return;
    }
    const fromWorld = store.state.world;
    store.set({ world: w });
    engine.setWorld(w); // the room's sound follows the picture
    analytics.track('world_changed', { from: fromWorld, to: w });
    analytics.setSuper({ world: w });
    analytics.world(w);
    if (w !== 'dj' && store.state.outputMode === 'speakers') actions.setOutput('orbs'); // the speakers are in the club
    ui.toast(WORLD_NAMES[w] ?? w, { ms: 1400 });
    ui.toast(null, { tip: 'world' });
    if (afterWorld) { const run = afterWorld; afterWorld = null; run(); } // a preset's output and room echo
  },
  cycleWorld() {
    const i = WORLD_ORDER.indexOf(store.state.world);
    actions.setWorld(WORLD_ORDER[(i + 1) % WORLD_ORDER.length]);
  },
  setRoom(v) {
    engine.setRoom(v);
    store.set({ room: v });
    analytics.feature('room');
  },
  /**
   * Back to the sound as it comes in (the shared tab or the track as recorded): every mixer effect off, normal speed,
   * no auto-orbit, no room echo, no mute or solo, and each sound's tone and spot as the track brought them.
   * The look of the room, the tempo and the hot cues are left alone: they don't change the sound.
   */
  resetSound() {
    if (storyBlocked()) return;
    if (store.state.study.running) return ui.toast('The sound is already plain during study runs', { ms: 1800 });
    analytics.track('dj_action_used', { action: 'reset_sound' });
    controller.resetSounds();
    dj.f.mixer?.clearChannels();
    const { cues: _c, bpm: _b, ...mixer } = djDefaults().mixer;
    dj.set({ speed: 1, spin: { on: false }, mixer });
    if (store.state.room !== 0) actions.setRoom(0);
    ui.toast(engine.isLive ? 'Original sound: you now hear the tab as it plays' : 'Original sound: every effect is off', { ms: 2200 });
  },

  // ---------- ACTIONS: look to listen, recentre and small helpers ----------
  toggleAttention() {
    if (!store.state.head.enabled) {
      ui.toast('Turn on head tracking first (T)', { warn: true });
      return;
    }
    const on = !store.state.head.attention;
    headAddon.setAttention(on);
    ui.toast(on ? 'Look to listen on: face a sound to bring it forward' : 'Look to listen off', { ms: 2200, tip: on ? 'attention' : null });
  },
  recentreHead() {
    look.yaw = 0;
    look.pitch = 0;
    if (store.state.head.enabled) headAddon.recentre();
    ui.toast('Recentred', { ms: 1200, tip: 'recentre' });
  },
  toast: (m, o) => ui.toast(m, o),
  sliderStart: () => {
    lastPanelUse = performance.now();
    runner.note('adjust');
  },

  // ---------- ACTIONS: accessibility ----------
  toggleA11y() {
    const on = !store.state.a11yMode;
    store.set({ a11yMode: on });
    studyUI.setA11y(on);
    ui.toast(on ? 'Accessibility mode on: audio cues and speech' : 'Accessibility mode off', { ms: 2000 });
    if (on) a11y.speak('Accessibility mode on');
  },
  toggleScreenOff() {
    const on = !store.state.screenOff;
    store.set({ screenOff: on });
    studyUI.setScreenOff(on);
    if (on && !store.state.a11yMode) actions.toggleA11y(); // eyes-free use needs the audio cues
  },

  // ---------- ACTIONS: user study ----------
  _beginStudy({ participantId, condition }, running) {
    if (store.state.head.enabled) actions.setHeadTracking(false); // study conditions stay comparable
    resetExperience({ state: store.state, actions }); // plain room, original sounds, ±90° range
    store.set({ study: { participantId, condition, running } });
    logger.setContext({ participant: participantId, condition, task_id: '' });
    logger.start();
    studyUI.updateLogCount();
  },
  runTasks(fields) {
    actions.cancelStudy(true);
    actions._beginStudy(fields, 'tasks');
    runner.start(performance.now());
  },
  runLoc(block, fields) {
    actions.cancelStudy(true);
    actions._beginStudy(fields, 'localization');
    loc.start({ block }, performance.now());
    if (block === 'front') ui.toast(`Localization (${store.state.spatialMode === 'hrtf' ? '3D' : 'stereo'}): point where each beep came from, then pinch / click`, { ms: 4000 });
    else ui.toast('Front/back: press F if the beep was in front, B if behind', { ms: 4000 });
  },
  giveUp() {
    if (runner.running) runner.giveUp(performance.now());
  },
  cancelStudy(silent = false) {
    const was = runner.running || loc.running;
    runner.abort();
    loc.cancel();
    if (was) {
      store.set({ study: { ...store.state.study, running: null } });
      studyUI.renderTask({ running: false });
      studyUI.renderLoc({ running: false });
      if (!silent) ui.toast('Study run stopped', { ms: 1800 });
    }
  },
  /** Answers a front/back trial; returns false when none is running (so F can mean Watch mode instead). */
  fb(choice) {
    if (!loc.running) return false;
    loc.respondFB(choice, performance.now());
    return true;
  },
  exportLog() {
    if (!logger.count) {
      ui.toast('Nothing logged yet — run a study task first', { warn: true });
      return;
    }
    logger.download();
    ui.toast(`Exported ${logger.filename()}`, { ms: 3000 });
  },
  clearLog() {
    logger.clear();
    studyUI.updateLogCount();
    ui.toast('Log cleared', { ms: 1400 });
  },

  // ---------- ACTIONS: listen to another browser tab (see LIVE_AUDIO_PLAN.md) ----------
  /** Asks for a tab and makes it the live track. `hear` false = only visualize; the tab keeps playing as normal. */
  async beginLive(hear, streamId = null) {
    try {
      // With a pass from the companion extension there is no picker; Chrome mutes that tab, so it is always "Hear it here".
      if (streamId) hear = true;
      const cap = streamId ? await startTabCapture(streamId) : await startLiveCapture({ silenceTab: hear });
      const idx = engine.addLiveTrack(cap, { hear });
      store.set({ live: { on: true, hear }, tracks: engine.tracks.map((t) => ({ name: t.name })) });
      coachFacts.ownMusic = true;
      actions.setTrack(idx);
      if (hear && cap.silenced === false) {
        // Chrome says it did not silence the tab: both copies would play (an echo). Say so instead of leaving a mystery.
        ui.toast('Chrome did not silence that tab, so you may hear the song twice. Pause it there or use Just visualize.', { warn: true, ms: 7000 });
      } else {
        ui.toast(hear ? 'Listening to the tab. You hear it here now.' : 'Listening to the tab. Your music keeps playing there.', { ms: 3500 });
      }
      logger.log('live_start', { extra: { hear, silenced: cap.silenced } });
      liveStartedAt = performance.now();
      analytics.track('live_audio_started', { via: streamId ? 'extension' : 'picker', hear });
      analytics.feature('live_audio');
      // Echo check for the console (and the debug panel, D): after the fade-in, what the live sound path really does.
      setTimeout(() => {
        if (!engine.isLive) return;
        const d = engine.liveDiagnostics();
        console.info('[live] echo check', d, liveEchoRisks(d));
      }, 1000);
    } catch (err) {
      analytics.track('live_audio_failed', { reason: reasonFromError(err) });
      const msg = describeCaptureError(err);
      if (msg) ui.toast(msg, { warn: true, ms: 5000 });
    }
  },
  async startLive() {
    if (storyBlocked() || store.state.live.on) return;
    if (store.state.study.running) return ui.toast('Tab listening is off during study runs', { warn: true });
    if (!isLiveCaptureSupported()) return ui.toast('Tab sound needs Chrome or Edge', { warn: true });
    await actions.beginLive(true); // always play it here; the shared tab goes quiet
  },
  /** One click on a Spotify / YouTube tab found by the extension. If Chrome won't hand over the tab, fall back to the picker. */
  async connectTab(tabId) {
    if (storyBlocked() || store.state.live.on) return;
    if (store.state.study.running) return ui.toast('Tab listening is off during study runs', { warn: true });
    try {
      const streamId = await tabBridge.connect(tabId);
      await actions.beginLive(true, streamId);
    } catch (err) {
      console.info('[live] one-click connect failed, using the picker', err);
      await actions.beginLive(true); // Chrome wants the tab picked once: open the picker right away
    }
  },
  /** The browser or the user ended the sharing: the live track is gone, so go back to the first track. */
  liveEnded() {
    if (liveStartedAt) analytics.track('live_audio_stopped', { seconds: Math.round((performance.now() - liveStartedAt) / 1000) });
    liveStartedAt = 0;
    store.set({ live: { on: false, hear: false }, tracks: engine.tracks.map((t) => ({ name: t.name })) });
    actions.setTrack(0);
  },
  stopLive() {
    if (engine.stopLive() < 0) return;
    actions.liveEnded();
    ui.toast('Stopped listening to the tab', { ms: 2000 });
  },

  // ---------- ACTIONS: add your own audio file ----------
  async upload(file) {
    ui.toast(`Adding ${file.name}…`, { ms: 1500 });
    try {
      const idx = await engine.addUploadedTrack(file);
      store.set({ tracks: engine.tracks.map((t) => ({ name: t.name })) });
      actions.setTrack(idx);
      ui.toast(`♪ ${store.state.tracks[idx].name} — grab it and move it!`, { ms: 3000 });
      coachFacts.ownMusic = true;
    } catch (err) {
      console.warn(err);
      ui.toast('This file could not be decoded. Try an MP3, WAV or OGG file.', { warn: true, ms: 5000 });
    }
  },

  // ---------- ACTIONS: picture quality and views ----------
  setQuality(q, auto = false) {
    if (q === store.state.quality) return;
    if (!auto) qualityPinned = true; // the person chose: the frame-rate check never overrides them again
    const wasView = store.state.view;
    store.set({ quality: q, view: q === 'low' ? 'stage' : store.state.view });
    if (auto === 'no3d') {
      ui.toast("This browser can't show the 3D room, so you get the flat map. Everything works the same there.", { warn: true, ms: 9000, card: { title: 'No 3D here', icon: 'flat' } });
      return;
    }
    if (q === 'low' && auto) {
      ui.toast('Things got slow, so the 3D room was turned off to keep the sound smooth. The flat map works the same way.', {
        warn: true,
        card: { title: '3D paused', icon: 'cube' },
        ms: 12000,
        action: {
          label: 'Bring back 3D',
          onClick: () => {
            actions.setQuality('high');
            if (wasView === '3d' && scene3) store.set({ view: '3d' });
          },
        },
      });
      return;
    }
    ui.toast(q === 'low' ? 'Light mode: the flat map only, smoother on slow computers.' : '3D on. Press V to switch between the 3D room and the flat map.', { ms: 2600 });
  },
  /** 'auto' lets the governor choose; 'high' | 'medium' | 'low' forces a detail level. */
  setDetail(mode) {
    governor.setManual(mode);
    store.set({ detail: governor.manual ?? 'auto' });
    scene3?.setDetail(settingsFor(governor.tier));
    ui.toast(mode === 'auto' ? 'Detail: automatic' : `Detail: ${mode}`, { ms: 1400 });
  },
  swapView() {
    if (store.state.quality === 'low') {
      ui.toast('Light mode is on, so only the flat map is shown. Turn 3D back on to see the room.', { warn: true, ms: 8000, card: needs3dCard, action: { label: 'Turn on 3D', onClick: () => { actions.setQuality('high'); if (scene3) actions.swapView(); } } });
      return;
    }
    if (!scene3) {
      ui.toast('3D view is not available on this device', { warn: true });
      return;
    }
    store.set({ view: store.state.view === 'stage' ? '3d' : 'stage' });
  },

  // ---------- ACTIONS: hand calibration ----------
  startCalibration() {
    controller.reset();
    analytics.track('calibration_started');
    calibration.start();
    ui.toast('Calibration: hold still at each position', { ms: 2500, tip: 'calibration' });
  },
  cancelCalibration() {
    if (!calibration.active) return;
    analytics.track('calibration_cancelled');
    calibration.cancel();
    ui.showCalibration({ active: false });
    ui.toast('Calibration cancelled', { ms: 1400 });
  },
  resetCalibration() {
    analytics.track('calibration_reset');
    calibration.cancel();
    ui.showCalibration({ active: false });
    clearCalibration(CONFIG.STORAGE_KEY);
    Object.assign(CONFIG.MAP, DEFAULT_MAP);
    ui.setCalibState('default range');
    ui.toast('Calibration reset to defaults', { ms: 2000 });
  },

  // ---------- ACTIONS: tone sliders, help and settings ----------
  trackShortcut: (key) => analytics.trackShortcut(key),
  setParam: (k, v) => { analytics.trackParam(k, 'slider'); return controller.setParam(k, v); }, // never the value, only which control
  resetParam: (k) => controller.resetParam(k),
  setPosition: (id, p) => controller.setPosition(id, p),
  selectParam: (k) => k && controller.selectParam(k),
  showHelp: (on) => { if (on) analytics.track('help_opened'); return ui.showHelp(on); },
  showSettings: (on, tab) => { if (on !== false) analytics.track('settings_opened', { tab: typeof tab === 'string' ? tab : undefined }); return ui.showSettings(on, tab); },
  state: () => store.state,
};

// ============================================================================
// SECTION 5: CREATE THE PARTS AND CONNECT THEM
// Each create...() call builds one module and passes it what it needs.
// ============================================================================
const ui = createUI({ store, actions });
// Spotify / YouTube tabs reported by the companion extension (extension/); nothing happens without it.
const tabBridge = createTabBridge(
  (s) => store.set({ musicTabs: { installed: s.installed, stale: s.stale, tabs: [...s.tabs] } }),
  (streamId) => { if (!store.state.live.on) actions.beginLive(true, streamId); }, // toolbar-icon click on the music tab
);
const entryCard = createEntryCard();
let countdownTimer = null;
let recStartedAt = 0; // for the analytics length of a recording
let storyStartedAt = 0; // for the analytics time at which First Night was skipped
let liveStartedAt = 0; // for the analytics length of a tab-listening session
let fallbackOffered = false;
let stageCapture; // created once the demo HUD exists, below

// ---------- Recorder ----------
const recorder = createRecorder({
  engine,
  onTick: (ms) => {
    const time = formatElapsed(ms);
    if (store.state.recording.time !== time) store.set({ recording: { ...store.state.recording, time } });
  },
  onWarn: () => ui.toast(`Recording stops automatically at ${CONFIG.RECORD.MAX_MINUTES} minutes`, { warn: true, ms: 5000 }),
  onStop: ({ filename, reason }) => {
    stageCapture.stop();
    clearInterval(countdownTimer);
    countdownTimer = null;
    store.set({ recording: { phase: 'idle', count: 0, time: '00:00' } });
    if (reason === 'cancel') analytics.track('recording_cancelled');
    else analytics.track('recording_saved', { reason: reason === 'limit' ? 'limit' : reason === 'error' ? 'error' : 'user', seconds: recStartedAt ? Math.round((performance.now() - recStartedAt) / 1000) : 0, format: recFormat });
    recStartedAt = 0;
    if (reason === 'cancel') ui.toast('Recording cancelled', { ms: 1600 });
    else if (reason === 'error') ui.toast('The recorder hit an error. Saved what it had.', { warn: true, ms: 5000 });
    else ui.toast(`Saved ${filename}${reason === 'limit' ? ' (10 minute limit reached)' : ''}`, { ms: 5000 });
  },
});
const recFormat = formatLabel();
const recSupported = isRecordingSupported();
const refreshRecording = () => ui.renderRecording(store.state.recording, !!store.state.study.running, recSupported, recFormat, store.state.live.on);
store.subscribe((_s, patch) => ('recording' in patch || 'study' in patch || 'live' in patch) && refreshRecording());
// A live tab has no start, end or speed: grey out the deck and every control tagged data-live-off while one is connected.
store.subscribe((s, patch) => {
  if (!('live' in patch)) return;
  dj.deck.setLive(s.live.on);
  appEl.classList.toggle('live', s.live.on);
  for (const el of document.querySelectorAll('[data-live-off]')) el.toggleAttribute('inert', s.live.on);
});
refreshRecording();

// ---------- Controller (gestures and mouse -> changes to the sounds) and guides ----------
const logger = createLogger();
const headIntro = createHeadIntro({ store, engine, speak: (t) => a11y.speak(t), mount: $('main') });
const a11y = createAccessibility({ store, earcons: createEarcons(engine) });
const controller = createController({ store, engine, stage, ui, actions, a11y, logger, getCamera: () => view.camera });

// ---------- First Night story ----------
const storyOffer = createStoryOffer();
const story = createStory({
  store,
  engine,
  controller,
  getScene: () => scene3,
  getView: () => view,
  speak: (t) => a11y.speak(t), // spoken only when audio cues (A) are on
  toast: (t, o) => ui.toast(t, o),
  setLocked: (on) => { storyLocked = on; },
  onFinish: (reason) => {
    if (reason === 'skip') analytics.track('story_skipped', { at_s: Math.round((performance.now() - storyStartedAt) / 1000) });
    else analytics.track('story_completed');
  },
  mount: $('main'),
  /** The lake, the Night Garden, orbs and some room echo: what the script assumes. */
  prepare() {
    const idx = store.state.tracks.findIndex((t) => t.name === STORY_TRACK);
    if (idx < 0) {
      ui.toast('First Night needs the Night Garden track', { warn: true });
      return false;
    }
    if (!scene3 || store.state.quality !== 'high') {
      ui.toast(scene3 ? 'First Night needs the 3D room, which is off right now (Light mode).' : "First Night needs the 3D room, which this browser can't show.", { warn: true, ms: 8000, action: scene3 ? needs3d : null, card: needs3dCard });
      return false;
    }
    if (idx !== store.state.trackIndex) actions.setTrack(idx, { silent: true });
    else for (const s of store.state.sources) engine.setSourceParam(s.id, 'gain', 0);
    actions.setWorld('lake', { instant: true });
    actions.setOutput('orbs');
    actions.setRoom(0.6);
    return true;
  },
});

// ---------- Study panel and demo labels ----------
const studyUI = createStudyUI({ store, logger, actions });
const demoHud = createDemoHud({ store, mount: $('main'), lastChange: () => controller.lastChange });
stageCapture = createStageCapture({
  store,
  hud: demoHud,
  video: videoEl,
  canvases: { stage: $('stage'), scene: $('scene3d'), spectrum: $('spectrum'), overlay: $('overlay') },
  getTime: () => store.state.recording.time,
});
$('tglHud').addEventListener('click', () => {
  demoHud.setManual(!demoHud.manual);
  $('tglHud').classList.toggle('on', demoHud.manual);
  $('tglHud').setAttribute('aria-pressed', String(demoHud.manual));
});

// Study modules. Tasks start from a clean Demo Band each time so every participant begins equal.
const runner = createTaskRunner({
  getState: () => store.state,
  logger,
  setup: (task) => {
    actions.setTrack(0);
    store.set({ selectedParam: 'bass', applyToneTo: 'focused' });
    a11y.speak(task.text);
  },
  onUpdate: (s) => {
    studyUI.renderTask(s);
    if (s.done || s.aborted) {
      store.set({ study: { ...store.state.study, running: null } });
      studyUI.updateLogCount();
    }
    if (s.done) studyUI.showTaskSummary(s.results);
  },
});
const loc = createLocalizationTest({
  engine,
  logger,
  onUpdate: (s) => {
    studyUI.renderLoc(s);
    if (!s.running && s.summary) {
      store.set({ study: { ...store.state.study, running: null } });
      studyUI.updateLogCount();
      studyUI.showLocSummary(s.summary);
    }
  },
});
let lastPointAt = 0;
const st0 = () => store.state;

// ---------- Keyboard, side panels and DJ features ----------
installKeyboard(actions);
const watchMode = createWatchMode({ store, actions, mainEl: $('main'), getDj: () => dj, getScene: () => scene3, getEngine: () => engine });
const tour = createTour({ store });
createToneFlyout({ panelEl: $('panel'), bubbleEl: $('toneBubble'), appEl });
const tools = createToolPanels({ railEl: $('rail'), panelEl: $('toolPanel'), appEl: appEl });
const dj = createDj({ store, engine, ui, actions, getScene: () => scene3, blocked: () => storyLocked, deckEl: $('deck'), tools });
dj.use(transportFeature());
dj.use(visFeature());
dj.use(legendFeature());
dj.use(spinFeature());
dj.use(roomFeature());
dj.use(mixerFeature());
const scope = createScope($('wave'), $('spectrum'));

// ============================================================================
// SECTION 6: 3D SCENE
// ============================================================================
// 3D scene loads lazily (keeps first paint fast); falls back to Light mode if WebGL is missing.
let scene3 = null;
createScene3d($('scene3d'))
  .then((s) => {
    scene3 = s;
    if (!s) {
      actions.setQuality('low', 'no3d');
      return;
    }
    if (governor.tier !== 'high') s.setDetail(settingsFor(governor.tier)); // a modest machine starts a step down

    // the graphics can be taken away by the browser; the sound keeps playing, and the picture returns by itself
    s.onContext({
      onLost: () => ui.toast('The 3D picture paused: the browser reset the graphics. The sound is still playing. Waiting for it to come back…', { warn: true, ms: 8000 }),
      onRestored: () => ui.toast('3D view is back', { ms: 2000 }),
    });
  })
  .catch((err) => {
    console.warn('3D scene failed', err);
    actions.setQuality('low', 'no3d');
  });
let lowFpsStreak = 0;
let qualityPinned = false; // set once the person picks Light / 3D themselves: no automatic switch after that
// anything the person does counts as input; the 3D controls fade after 3 s without it
for (const type of ['pointermove', 'pointerdown', 'wheel', 'keydown']) {
  window.addEventListener(type, () => { store.state.lastInputAt = performance.now(); }, { passive: true });
}

// ============================================================================
// SECTION 7: MOUSE CONTROL IN THE 3D VIEW
// Drag a sound to move it, wheel = distance, double-click = recentre.
// In the inside view, dragging empty space looks around.
// ============================================================================
let carryHeld = null; // while a sound is held with the mouse: re-aims it at the pointer, so looking around carries it

// Drag a sound to move it (inside and outside 3D views). Drag empty space to look around (inside view only):
// dragging pulls the world with the pointer. Double-click recentres.
{
  const el = $('scene3d');
  const V = CONFIG.HEAD.VIEW;
  let drag = null;
  el.style.touchAction = 'none';
  // 3D picking. Inside: the camera sits at the listener's head. Outside (3D as the main view): the camera floats
  // above and behind, so the scene gives the ray from its own camera.
  const outside = () => !store.state.head.inside;
  const pickable = () => !outside() || (store.state.view === '3d' && !!scene3);
  const PICK_DEG_OUTSIDE = 6; // the camera is ~6 m away outside, so the inside 12° would cover a metre
  const rayAt = (e) => {
    const r = el.getBoundingClientRect();
    const aspect = r.width / Math.max(1, r.height);
    const ndcX = ((e.clientX - r.left) / r.width) * 2 - 1;
    const ndcY = 1 - ((e.clientY - r.top) / r.height) * 2;
    if (outside() && scene3) return scene3.rayAt(ndcX, ndcY);
    return screenToRay({ ndcX, ndcY, camera: view.camera, fov: fovFor(aspect, CONFIG.HEAD.VIEW), aspect });
  };
  const pickAt = (e) => pickSound(rayAt(e), store.state.sources, outside() ? PICK_DEG_OUTSIDE : undefined);
  let grabbed3d = false;
  let pointer = null; // last pointer position, so the held sound can follow the view without the mouse moving
  const holdAtPointer = () => {
    const s = store.state.sources.find((x) => x.id === controller.grabbedId);
    // outside, the camera is beyond the sphere: keep the sound on the side it is on (and on the rim when off it)
    const p = s && pointer && pointOnSphere(rayAt(pointer), s.dist, outside() ? s : null);
    if (p) controller.move3d({ az: p.az, el: p.el });
  };
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !pickable()) return;
    const hit = pickAt(e);
    if (hit && controller.grab3d(hit.id)) {
      grabbed3d = true;
      pointer = { clientX: e.clientX, clientY: e.clientY };
      // inside: re-aim every frame, so looking around carries the sound. Outside the camera only drifts on its own,
      // so following it would make a held sound creep (and re-send its position every frame): pointer moves only.
      carryHeld = outside() ? null : holdAtPointer;
      el.setPointerCapture(e.pointerId);
      el.style.cursor = 'grabbing';
      return;
    }
    if (outside()) return; // looking around only means something from inside the head
    drag = { x: e.clientX, y: e.clientY };
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', (e) => {
    if (grabbed3d) {
      pointer = { clientX: e.clientX, clientY: e.clientY };
      holdAtPointer();
      return;
    }
    if (!drag) {
      // the cursor says what a press will do: grab a sound, or look around
      if (pickable()) {
        const over = pickAt(e);
        el.style.cursor = over ? 'grab' : outside() ? '' : 'move';
        if ((over?.id ?? null) !== store.state.pointerHoverId) store.set({ pointerHoverId: over?.id ?? null });
      }
      return;
    }
    look.yaw -= (e.clientX - drag.x) * V.DRAG_DEG_PX;
    look.yaw = ((look.yaw + 540) % 360) - 180;
    look.pitch = Math.max(-V.MAX_PITCH, Math.min(V.MAX_PITCH, look.pitch + (e.clientY - drag.y) * V.DRAG_DEG_PX));
    drag = { x: e.clientX, y: e.clientY };
  });
  const end = () => {
    drag = null;
    if (grabbed3d) {
      grabbed3d = false;
      carryHeld = null;
      controller.grabEnd();
      el.style.cursor = 'grab';
    }
  };
  // wheel: distance of the sound being held, or under the pointer
  el.addEventListener('wheel', (e) => {
    if (!pickable()) return;
    const id = controller.grabbedId ?? pickAt(e)?.id;
    const s = store.state.sources.find((x) => x.id === id);
    if (!s) return;
    e.preventDefault();
    controller.setPosition(s.id, { dist: s.dist * Math.exp(e.deltaY * 0.001) });
  }, { passive: false });
  el.addEventListener('pointerleave', () => {
    if (store.state.pointerHoverId !== null && !grabbed3d) store.set({ pointerHoverId: null });
  });
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('dblclick', () => actions.recentreHead());
}

// ============================================================================
// SECTION 8: SMALL HELPERS
// ============================================================================
function controllerReset() {
  if (controller.grabbing) controller.grabEnd();
}

// Leaving full screen (Esc) also leaves immersive or Watch mode.
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement && immersiveFs && store.state.immersive) actions.setImmersive(false);
  if (!document.fullscreenElement && watchFs && store.state.watch) actions.setWatch(false);
});

// ============================================================================
// SECTION 9: START THE APP
// start() sets up audio, loads the first track and begins the loop.
// It runs by itself in mouse mode; the camera is offered about 2 seconds later.
// ============================================================================
async function start(useCamera) {
  startEl.hidden = true;
  $('startErr').hidden = true;
  try {
    // AudioContext is created synchronously inside the click handler (autoplay rule).
    const audioReady = engine.init();

    let cameraNote = null;
    if (useCamera) {
      try {
        await startCamera(videoEl);
        analytics.track('camera_started', { context: 'start' });
        try {
          tracker = await createHandTracker(videoEl);
        } catch (trackerErr) {
          analytics.track('hand_tracker_failed', { reason: reasonFromError(trackerErr) });
          throw trackerErr;
        }
        hasCamera = true;
      } catch (err) {
        console.warn(err);
        if (!tracker) analytics.track('camera_failed', { context: 'start', reason: reasonFromError(err) });
        cameraNote = err.code ? err.message : 'Hand tracking could not start. Using mouse mode instead.';
        tracker = null;
        hasCamera = false;
      }
    }

    await audioReady;
    const sources = engine.loadTrack(0);
    store.set({
      started: true,
      tracks: engine.tracks.map((t) => ({ name: t.name })),
      trackIndex: 0,
      sources,
      focusedSourceId: sources[0].id,
      playing: true,
      spatialMode: 'hrtf',
    });
    dj.start();
    analytics.setSuper({ input_mode: hasCamera ? 'camera' : 'mouse', world: store.state.world, view: store.state.view, quality: store.state.quality, has_extension: !!store.state.musicTabs?.installed });
    analytics.sessionStarted({ entry_mode: hasCamera ? 'camera' : 'mouse', camera_requested: !!useCamera }); // the app starts itself in mouse mode
    // ask about the camera first, then the first-run tour (once), so the two never overlap
    setTimeout(() => offerCamera().finally(() => tour.start({ headIntroActive: headIntro.active })), 1800);
    dj.onTrack(engine.tracks[0].name, 0);
    const mode = hasCamera ? 'camera' : 'mouse';
    mouse.setEnabled(true); // the mouse always works, also with hand control on
    store.set({ inputMode: mode });
    if (!hasCamera) ui.els.camCard.classList.remove('hidden');

    appEl.removeAttribute('aria-hidden');
    appEl.classList.add('ready');
    try {
      if (!localStorage.getItem(CONFIG.UI.TIP_KEY)) {
        localStorage.setItem(CONFIG.UI.TIP_KEY, '1');
        setTimeout(() => ui.toast(mode === 'camera' ? 'Welcome! Pinch a sound and move your hand to place it around your head. Press ? for help.' : 'Welcome! Drag a sound to place it around your head. Press ? for help.', { ms: CONFIG.UI.TIP_MS }), 1500);
      }
    } catch { /* storage blocked: skip the tip */ }
    if (cameraNote) setTimeout(() => ui.toast(cameraNote, { warn: true, ms: 6000 }), 700);
    requestAnimationFrame(loop);
  } catch (err) {
    console.error(err);
    startEl.hidden = false; // the only time this screen shows: something went wrong
    $('startErr').hidden = false;
    $('startErr').textContent = `Something went wrong: ${err.message}`;
    $('btnStartMouse').hidden = false; // "Try again"
  }
}
// "Try again" after a failed start
$('btnStartMouse').addEventListener('click', () => { $('btnStartMouse').hidden = true; start(false); });

// Browsers keep sound off until the page gets a click or key press: wake the audio on the first one.
{
  const wake = () => {
    removeEventListener('pointerdown', wake, true);
    removeEventListener('keydown', wake, true);
    if (engine.ctx?.state === 'suspended') engine.ctx.resume().catch(() => {});
  };
  addEventListener('pointerdown', wake, true);
  addEventListener('keydown', wake, true);
}

/**
 * Warms the HTTP cache with the hand model and the MediaPipe runtime while the camera offer is read, so tracking starts
 * sooner after Yes. Low priority, once, errors ignored. (The loader picks vision_wasm_internal.* when not a module worker.)
 */
let trackerWarmed = false;
function warmHandTracker() {
  if (trackerWarmed) return;
  trackerWarmed = true;
  const base = import.meta.env.BASE_URL;
  for (const path of ['models/hand_landmarker.task', 'mediapipe/wasm/vision_wasm_internal.js', 'mediapipe/wasm/vision_wasm_internal.wasm']) {
    fetch(`${base}${path}`, { priority: 'low' }).then((r) => r.arrayBuffer()).catch(() => {});
  }
  import('@mediapipe/tasks-vision').catch(() => {}); // the JS bundle too
}

// The camera invitation: shown once, a moment after the studio opens in mouse mode.
function offerCamera() {
  return new Promise((resolve) => {
    const el = $('camOffer');
    if (!navigator.mediaDevices?.getUserMedia || hasCamera) return resolve();
    warmHandTracker();
    const yes = $('coYes');
    const no = $('coNo');
    const err = $('coErr');
    const close = () => {
      el.classList.remove('open');
      setTimeout(() => { el.hidden = true; }, 350);
      el.removeEventListener('keydown', onKey);
      resolve();
    };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    el.addEventListener('keydown', onKey);
    no.onclick = close;
    yes.onclick = async () => {
      yes.disabled = no.disabled = true;
      yes.firstElementChild.textContent = 'Starting camera…';
      err.hidden = true;
      try {
        await startCamera(videoEl);
        tracker = await createHandTracker(videoEl);
        hasCamera = true;
        actions.setInputMode('camera');
        close();
      } catch (e) {
        console.warn(e);
        tracker = null;
        hasCamera = false;
        err.hidden = false;
        err.textContent = (e && e.code ? e.message : 'The camera could not start.') + ' You can keep using the mouse.';
        yes.disabled = no.disabled = false;
        yes.firstElementChild.textContent = 'Try again';
      }
    };
    el.hidden = false;
    requestAnimationFrame(() => el.classList.add('open'));
    yes.focus();
  });
}

// open straight into the studio (mouse mode); the camera is offered once inside
start(false);

// ============================================================================
// SECTION 10: MAIN LOOP (the heart of the app)
// Runs on every frame: input -> smooth -> recognise -> control -> sound -> draw.
// Search for "STEP" to jump between its parts.
// ============================================================================
let lastNow = performance.now();
let fpsAcc = 0;
let fpsCount = 0;
let renderFps = 0;
let idleNow = false; // drawing at the idle rate (PERF_PLAN.md P1.1)
let lastPoseSum = NaN; // sum of all sound positions last frame: a change means something moves by itself
const frameGate = createFrameGate({ toleranceMs: CONFIG.PERF.FRAME_TOLERANCE_MS });
let lastRawT = -1;
let handSrc = 'camera'; // with hand control on: which one is steering right now ('camera' | 'mouse')
const noHand = createNoHandNudge();
let smoothed = { t: 0, left: null, right: null };
const levels = new Map();

/** Adds the hand's size to each hand; the size tells how near the hand is. */
function withScale(frame) {
  const out = { ...frame };
  for (const side of ['left', 'right']) {
    const h = frame[side];
    out[side] = h ? { ...h, scaleSmooth: handScale(h.lm) } : null;
  }
  return out;
}

/** True when something on screen moves without input: these keep the full frame rate even when paused. */
function animatingNow() {
  const st = store.state;
  let sum = 0;
  for (const s of st.sources) sum += s.az + s.el * 7 + s.dist * 13;
  const moved = sum !== lastPoseSum;
  lastPoseSum = sum;
  return moved || worldFade.busy || st.watch || st.head.enabled || !!st.live?.on || calibration.active || headIntro.active;
}


// ---------- the coach: notices when someone looks stuck and offers one hint (ui/coach.js) ----------
const coach = createCoach();
const coachFacts = { startedAt: null, moves: 0, lastMoveAt: 0, misses: [], toolsOpened: false, ownMusic: false };
/** One-click buttons for the hints that have an obvious next step. */
const COACH_ACTIONS = {
  audioWaiting: { label: 'Start sound', onClick: () => engine.ctx?.resume().catch(() => {}) },
  paused: { label: 'Play', onClick: () => { if (!store.state.playing) actions.togglePlay(); } },
  shape: { label: 'Open Mix', onClick: () => actions.openMixer() },
  ownMusic: { label: 'Add a file', onClick: () => $('fileInput')?.click() },
};
store.subscribe((st, patch) => {
  if ('started' in patch && st.started && coachFacts.startedAt === null) coachFacts.startedAt = performance.now();
  if ('grabbedSourceId' in patch) {
    if (st.grabbedSourceId !== null) coachFacts.moves++;
    else coachFacts.lastMoveAt = performance.now();
  }
});
// a press on the main view that grabs nothing counts as a miss (the small second view does not count)
for (const [id, view] of [['stage', 'stage'], ['scene3d', '3d']]) {
  $(id)?.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || store.state.view !== view || (view === '3d' && store.state.head.inside)) return;
    setTimeout(() => {
      if (store.state.grabbedSourceId === null) coachFacts.misses.push(performance.now());
    }, 180);
  });
}
$('rail')?.addEventListener('pointerdown', () => { coachFacts.toolsOpened = true; });
$('toneBubble')?.addEventListener('pointerenter', () => { coachFacts.toolsOpened = true; });
function runCoach(now) {
  const st = store.state;
  if (coachFacts.startedAt === null) return;
  coachFacts.misses = coachFacts.misses.filter((t) => now - t < 12000);
  const offer = $('camOffer');
  const id = coach.update({
    now,
    startedAt: coachFacts.startedAt,
    quiet: tour.active || !!st.study.running || st.watch || storyLocked || calibration.active || headIntro.active || (offer && !offer.hidden) || document.hidden,
    busy: controller.grabbing || controller.adjusting,
    audioWaiting: engine.ctx?.state === 'suspended',
    playing: !!st.playing,
    moves: coachFacts.moves,
    lastMoveAt: coachFacts.lastMoveAt,
    missesRecent: coachFacts.misses.length,
    spatialMode: st.spatialMode,
    inputMode: handSrc === 'mouse' || st.inputMode === 'mouse' ? 'mouse' : 'camera',
    view: st.view,
    toolsOpened: coachFacts.toolsOpened,
    ownMusic: coachFacts.ownMusic || !!st.live?.on,
    seen: (hint) => ui.tipSeen(hint),
  });
  if (!id) return;
  if (id === 'missedBall') coachFacts.misses = [];
  ui.toast(null, { tip: id, action: COACH_ACTIONS[id] ?? null });
}

function loop(now) {
  requestAnimationFrame(loop);
  // ---------- STEP 1: decide whether to draw this frame (slower when idle) ----------
  const sNow = store.state;
  const fps = targetFps({
    playing: sNow.playing,
    lastInputAt: sNow.lastInputAt,
    now,
    recording: sNow.recording.phase !== 'idle',
    storyActive: story.running,
    studyActive: !!sNow.study.running || runner.running || loc.running,
    animating: animatingNow(),
  }, CONFIG.PERF);
  idleNow = fps < CONFIG.PERF.MAX_FPS;
  if (!frameGate.shouldDraw(now, fps)) return;
  const dt = Math.min(0.1, (now - lastNow) / 1000);
  lastNow = now;

  // ---------- STEP 2: measure the frame rate; switch to 2D if it stays too slow ----------
  fpsAcc += dt;
  fpsCount++;
  if (fpsAcc >= 0.5) {
    renderFps = fpsCount / fpsAcc;
    fpsAcc = 0;
    fpsCount = 0;
    ui.setFps(store.state.inputMode === 'camera' ? tracker?.stats.trackFps ?? 0 : renderFps);
    runCoach(now);
    // performance pass: sustained slow rendering with 3D on → Light mode
    // (immersive mode never drops to 2D: losing the world mid-session is worse than losing detail)
    // (only as a last resort: detail is already at its lowest, nothing was forced by hand, and it is still slow)
    if (!qualityPinned && store.state.quality === 'high' && scene3 && !store.state.immersive && !store.state.watch && !document.hidden && !idleNow && now > 6000 && renderFps < 20 && governor.tier === 'low' && !governor.manual) lowFpsStreak++;
    else lowFpsStreak = 0;
    if (lowFpsStreak >= 8) {
      lowFpsStreak = 0;
      actions.setQuality('low', true);
    }
  }

  // ---------- STEP 3: get the hand (camera or mouse), smooth it, recognise gestures ----------
  // input → smooth → recognize → control
  let frame;
  let rawFrame;
  if (store.state.inputMode === 'camera' && tracker) {
    // hands and mouse together: the hand leads, the mouse takes over while it is being used
    const mouseActive = mouse.isActive(now, MOUSE_HOLD_MS);
    handSrc = pickInputSource({ current: handSrc, mouseActive, busy: controller.grabbing || controller.adjusting, calibrating: calibration.active });
    const raw = tracker.getFrame(now);
    if (raw.t !== lastRawT) {
      lastRawT = raw.t;
      smoothed = smoother.apply(raw, now);
    }
    if (noHand.update({ now, watching: !!videoEl.srcObject?.active, handSeen: !!raw.right, mouseActive })) {
      ui.toast('Sit back a little, face the camera and raise your right hand. The mouse works too.', { ms: 9000, warn: true, card: { title: "Can't see your hand", icon: 'hand' } });
    }
    if (handSrc === 'mouse') {
      rawFrame = mouse.getFrame(now);
      frame = withScale(rawFrame);
    } else {
      rawFrame = raw;
      frame = smoothed;
    }
  } else {
    rawFrame = mouse.getFrame(now);
    frame = withScale(rawFrame);
  }
  const gests = recognizer.update(frame, now);
  // only camera gestures count, not mouse-simulated ones; counted per gesture, never one event per frame
  if (hasCamera && store.state.inputMode === 'camera' && handSrc === 'camera' && gests.events.length) {
    for (const ev of gests.events) analytics.gesture(ev.type);
  }

  // ---------- STEP 4: calibration and the listening test may take over the gestures ----------
  if (calibration.active) {
    // calibration owns the right hand: no grabs / gestures while it runs
    gests.events.length = 0;
    const r = gests.right;
    const res = calibration.update(r.palm ? { palm: r.palm, scale: r.scale } : null, now, DEFAULT_MAP);
    ui.showCalibration(res);
    if (res.done) {
      ui.showCalibration({ active: false });
      if (res.ok) {
        Object.assign(CONFIG.MAP, res.map);
        saveCalibration(CONFIG.STORAGE_KEY, { ...res.map });
        ui.setCalibState('calibrated');
        ui.toast('Calibration saved ✓', { ms: 2500 });
      } else {
        ui.toast(`${res.reason} Kept the previous range.`, { warn: true, ms: 6000 });
      }
    }
  }
  // listening test: a right-hand pinch is an answer, not a grab
  if (loc.running) {
    for (let i = gests.events.length - 1; i >= 0; i--) {
      if (gests.events[i].type === 'grabStart') {
        const p = gests.right.palm;
        if (p) loc.respond(handToSpherical(p, gests.right.scale || 0.19, CONFIG.MAP).az, now);
        gests.events.splice(i, 1);
      }
    }
    if (store.state.screenOff && st0().cursor.right && now - lastPointAt > 500) {
      lastPointAt = now;
      a11y.pointAt(st0().cursor.right.az);
    }
  }
  for (const ev of gests.events) {
    if (ev.type === 'grabStart') runner.note('grab');
    else if (ev.type === 'adjustStart') runner.note('adjust');
  }

  // ---------- STEP 5: apply the gestures: move the sounds and update the features ----------
  const tAudio0 = performance.now();
  story.update(now);
  if (worldFade.busy) {
    const f = worldFade.update(performance.now());
    fadeEl.style.opacity = f.alpha.toFixed(3);
    if (f.swap) actions.applyWorld(f.swap); // fully dark: swap picture and room sound together
  }
  controller.update(gests, frame, now);
  if (controller.adjusting || controller.grabbing || st0().cursor.right) store.state.lastInputAt = now; // a hand in view is input too
  engine.updatePaths(store.state.sources, now); // sounds that move by themselves
  dj.update(now, dt);
  watchMode.update(now);
  headAddon?.update(now);

  // ---------- STEP 6: work out where the listener is looking ----------
  // one answer for both the picture and the ears
  insideT = damp(insideT, store.state.head.inside ? 1 : 0, CONFIG.HEAD.VIEW.INSIDE_TC, dt);
  view = resolveView({ head: store.state.head.pose, manual: look, inside: insideT < 0.001 ? 0 : insideT > 0.999 ? 1 : insideT, reducedMotion, cfg: CONFIG.HEAD.VIEW });
  const listenerNeutral = isNeutral(view.listener);
  if (!(listenerNeutral && listenerWasNeutral)) engine.setListenerPose(listenerNeutral ? null : view.listener);
  listenerWasNeutral = listenerNeutral;
  if (carryHeld) {
    if (controller.grabbing) carryHeld();
    else carryHeld = null;
  }
  headIntro.update(now);
  runner.update(now);
  loc.tick(now);
  studyUI.tickTimer(now);

  // ---------- STEP 7: draw everything ----------
  // visuals
  for (const s of store.state.sources) levels.set(s.id, engine.level(s.id));
  cpu.audioMs = ease(cpu.audioMs, performance.now() - tAudio0);
  const st = store.state;
  // the 2D map, camera overlay and scope are hidden in immersive mode: don't spend frame time drawing them
  const draw2d = !((st.immersive || st.watch) && scene3 && st.quality === 'high');
  const t2d0 = performance.now();
  if (draw2d) {
    stage.render(now, dt, {
      sources: st.sources,
      focusedId: st.focusedSourceId,
      grabbedId: st.grabbedSourceId,
      hoverId: st.hoverSourceId,
      cursor: st.cursor.right,
      head: st.head,
      pinching: gests.right.state === 'pinching',
      levels,
      spin: dj.f.spin?.state(),
    });
    overlay.render(frame, gests);
  }
  ui.frame(levels, !!(frame.right || frame.left), { gests, now, flash: controller.flash, bump: controller.bump, leftHand: !!frame.left });
  demoHud.update(now);
  if (draw2d) scope.render(engine.analysers.master, engine.ctx.sampleRate, st.visCfg);
  cpu.draw2dMs = ease(cpu.draw2dMs, draw2d ? performance.now() - t2d0 : 0);
  if (scene3 && st.quality === 'high') scene3.render(now, dt, st, engine.analysers, engine.ctx.sampleRate, view, frame.source === 'camera' ? frame.right?.lm ?? null : null);
  if (scene3 && st.quality === 'high' && !scene3.lost && !document.hidden && !idleNow && now > 3000) {
    // whole-frame time, so audio and drawing both count; not fed while idle, where the slower rate is on purpose
    const tier = governor.update(dt * 1000, now);
    if (tier) scene3.setDetail(settingsFor(tier));
  }

  // ---------- STEP 8: collect the numbers for the debug panel (D) ----------
  cpu.tier = governor.tier + (governor.manual ? ' (set by hand)' : '');
  if (scene3) {
    const s3 = scene3.stats;
    cpu.draw3dMs = ease(cpu.draw3dMs, st.quality === 'high' ? s3.ms : 0);
    cpu.drawCalls = s3.drawCalls;
    cpu.triangles = s3.triangles;
    cpu.worlds = s3.worlds;
    cpu.geometries = s3.geometries;
    cpu.textures = s3.textures;
  }
  cpu.panners = st.spatialMode === 'hrtf' ? (st.outputMode === 'speakers' ? 6 : st.sources.length) + 6 : 0; // + 6 wall echoes
  stageCapture.draw(); // no-op unless a stage-only recording is running (WebGL is readable only right after render)
  debug.update(now, {
    renderFps,
    cpu,
    trackFps: tracker?.stats.trackFps,
    trackMs: tracker?.stats.trackMs,
    delegate: tracker?.stats.delegate ?? 'n/a',
    latency: engine.latency,
    live: engine.isLive ? engine.liveDiagnostics() : null,
    inputMode: st.inputMode,
    spatialMode: st.spatialMode,
    head: { ...st.head, trackMs: headAddon?.stats?.trackMs, delegate: headAddon?.stats?.delegate ?? 'n/a' },
    gests,
    rawX: rawFrame.right ? palmCenter(rawFrame.right.lm).x : null,
    fltX: frame.right ? palmCenter(frame.right.lm).x : null,
  });
}

// ============================================================================
// SECTION 11: FINAL WIRING
// First button states, camera plugged in or removed, and the end of tab sharing.
// ============================================================================
if (savedCal) ui.setCalibState('calibrated');

// Reflect initial state in the UI before Start.
ui.setSeg(ui.els.spatialSeg, 'hrtf');
ui.setSeg(ui.els.outputSeg, 'orbs');
ui.setSeg(ui.els.inputSeg, 'mouse');
camBtn?.addEventListener('click', () => actions.toggleCamera());
store.subscribe((_s, patch) => { if ('head' in patch || 'inputMode' in patch) renderCam(); });
// first-time tips for the views, whichever way the person got there (V, Swap view, Bring back 3D, I)
{
  let prevView = store.state.view;
  let prevInside = !!store.state.head.inside;
  store.subscribe((st, patch) => {
    if (!store.state.started || st.watch || st.study?.running) return;
    if ('head' in patch && !!st.head.inside !== prevInside) {
      prevInside = !!st.head.inside;
      if (prevInside && !st.immersive) ui.toast(null, { tip: 'inside' });
    }
    if ('view' in patch && st.view !== prevView) {
      prevView = st.view;
      if (st.head.inside) return;
      ui.toast(null, { tip: st.view === '3d' ? 'view3d' : 'viewMap' });
    }
  });
}
navigator.mediaDevices?.addEventListener?.('devicechange', refreshCam);
navigator.permissions?.query({ name: 'camera' }).then((p) => { p.onchange = refreshCam; }).catch(() => {});
setInterval(renderCam, 1500); // the stream can end by itself (camera unplugged)
refreshCam();

// The browser's "Stop sharing" button (or closing the shared tab) ends the live track.
engine.onLiveEnded = () => {
  actions.liveEnded();
  ui.toast('Tab sharing stopped', { ms: 2500 });
};
