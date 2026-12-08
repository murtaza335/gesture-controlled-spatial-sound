// All tunable numbers live here. No magic numbers elsewhere.
export const CONFIG = {
  VIDEO: { width: 640, height: 480 },
  HANDEDNESS_SWAP: false, // tested on real hardware: MediaPipe labels already match the user's hands
  HAND_LOST_GRACE_MS: 300,
  SMOOTH: { minCutoff: 1.5, beta: 0.5, dCutoff: 1.0 },
  SMOOTH_DEPTH: { minCutoff: 0.4, beta: 0.2, dCutoff: 1.0 },
  PINCH_ON: 0.25,
  PINCH_OFF: 0.38,
  PINCH_DEBOUNCE_MS: 60,
  FINGER_EXT_RATIO: 1.15,
  THUMB_EXT_RATIO: 0.55,
  SWIPE_WINDOW_MS: 250,
  SWIPE_MIN_DIST: 0.25,
  SWIPE_MIN_SPEED: 1.2,
  SWIPE_COOLDOWN_MS: 800,
  SELECT_HOLD_MS: 400,
  SELECT_AFTER_PINCH_MS: 300,
  FIST_HOLD_MS: 800,
  ADJUST_SENSITIVITY: 2.0,
  GRAB_RADIUS: 0.15,
  MAP: {
    xMin: 0.2, xMax: 0.8,
    yMin: 0.2, yMax: 0.8,
    scaleFar: 0.1, scaleNear: 0.28,
    azMin: -90, azMax: 90,
    elMin: -30, elMax: 45,
    distMin: 0.5, distMax: 5,
  },
  AUDIO_RAMP_TC_POS: 0.03,
  AUDIO_RAMP_TC_PARAM: 0.05,
  ANALYSER_FFT: 2048,
  SOURCE_ANALYSER_FFT: 512,
  MAX_PIXEL_RATIO: 1.5,
  STORAGE_KEY: 'gsam.calibration',
  ASPECT: 4 / 3,
  // 3D look (IMMERSIVE_PLAN.md V2)
  VISUAL: {
    EXPOSURE: 1.0,
    BLOOM: { STRENGTH: 0.55, RADIUS: 0.5, THRESHOLD: 0.9 },
    HALO_PARTICLES: 36, // per sound
    HIT_RISE: 0.07, // level jump over its recent average that counts as a hit (draws an expanding ring)
    HIT_COOLDOWN_S: 0.2,
    LABEL_NEAR_PX: 170, // labels fade in when a sound is this close to the screen centre
  },
  // DJ controls (DJ_PLAN.md)
  DJ: {
    SPEED: { MIN: 0.5, MAX: 2, STEP: 0.01 },
    SEEK_XFADE_S: 0.03,
    SKIP_S: 10,
    SENS: { MIN: 0.25, MAX: 3, DEFAULT: 1, GATE_MAX: 0.2 },
    CROSSOVER_HZ: { LOW_MID: 145, MID_HIGH: 2500 }, // today's band split
    SPIN: { LAP_MIN_S: 4, LAP_MAX_S: 120, DEFAULT_LAP_S: 20, REDUCED_MAX_DEG_S: 10 },
    AVATAR: { SCALE: 1.6, SCALE_MAX: 2.5 },
    CUES_PER_TRACK: 4,
  },
  UI: { TIP_KEY: 'gsam.tipSeen', TIP_MS: 9000 }, // first-run welcome tip (UI_PLAN.md step 5)
  // Songs you add and live tabs start with no reverb (the built-in demos keep the default of the Reverb control).
  IMPORT_REVERB: 0,

  // Listen to another browser tab (see LIVE_AUDIO_PLAN.md)
  LIVE: {
    START_GAIN: 0.8, // level the live sound ramps up to
    RAMP_S: 0.3,
    VIDEO_FPS: 1, // the picker needs video; we keep it tiny and stop it
    WIDE_AZ: 35, // "Wide" mode: left and right as two sounds at -35 and +35 degrees
    BANDS: [200, 2500], // Hz: Bass | Mid | High crossovers
    TRACK_NAME: 'Live sound',
  },

  // Built-in demo recording (see RECORDING_PLAN.md)
  RECORD: {
    MAX_MINUTES: 10,
    WARN_AT_MINUTES: 9,
    AUDIO_BPS: 256000,
    VIDEO_BPS: 6000000,
    FPS: 30,
    COUNTDOWN_S: 3,
    HUD_WHEN_RECORDING: true,
    HUD_SETTING_FADE_MS: 2000,
    CHUNK_MS: 1000,
  },
  // Optional head-tracking add-on (see HEAD_TRACKING_PLAN.md)
  HEAD: {
    STORAGE_KEY: 'gsam.head',
    MODEL: 'models/face_landmarker.task',
    SMOOTH_ROT: { minCutoff: 1.5, beta: 0.05, dCutoff: 1.0 }, // degrees
    SMOOTH_POS: { minCutoff: 0.8, beta: 0.5, dCutoff: 1.0 }, // metres
    LOOKAHEAD_MS: 40,
    MAX_PREDICT_MS: 80,
    PREDICT_SPEED: [10, 40], // deg/s: prediction fades in across this range
    RAMP_TC: 0.015,
    HOLD_LOST_MS: 2000,
    EASE_NEUTRAL_MS: 1500,
    REACQUIRE_MS: 200,
    TRACKING_FRESH_MS: 150, // a sample older than this means the face was missed
    MAX_JUMP_DEG: 35,
    MAX_JUMP_FRAMES: 3,
    RANGE_WARN_DEG: 45,
    RECENTRE_HOLD_MS: 800,
    RECENTRE_MAX_MOVE_DEG: 4,
    POS_RECENTRE_TC_S: 60,
    LEAN_GAIN: 2.5,
    LEAN_MAX_M: 0.6,
    MIN_DIST: 0.25,
    NEAR_GAIN_MAX: 1.5,
    INSIDE: { OUT_FOV: 50, EYE_Y: 0.1, EDGE_MIN: 0.15 },
    // Immersive look-around (IMMERSIVE_PLAN.md §3)
    VIEW: { LOOK_GAIN: 1.5, LOOK_GAIN_PITCH: 0.6, DEAD_ZONE_DEG: 3, FOV: 60, MAX_HFOV: 90, MAX_PITCH: 70, DRAG_DEG_PX: 0.2, INSIDE_TC: 4 },
    INTRO: { STORAGE_KEY: 'gsam.headIntroSeen', LEFT_DEG: -20, RIGHT_DEG: 20, LEAN_M: 0.2, CENTRE_MS: 1500, SKIP_AFTER_MS: 15000, NO_FACE_MS: 6000 },
    ROOM: { SEND: 0.3, SECONDS: 1.2, DECAY: 3, IMMERSIVE: 0.6 },
    ATTENTION: { CONE_DEG: 18, EXIT_DEG: 25, DWELL_MS: 500, BOOST_DB: 3, DUCK_DB: -3, TC: 0.25, HOLD_AFTER_PANEL_MS: 3000 },
    NEAR_GAIN_MIN: 0.3,
    LEAN_SIM_M: 0.25, // how far the simulated head leans (hold W)
    SIM_TURN_DEG_S: 60,
    OFF_EASE_MS: 200,
  },
  // Browser and laptop load (PERF_PLAN.md)
  PERF: {
    MAX_FPS: 60, // nothing in the app gains from more
    IDLE_FPS: 30, // paused, nothing moving, no input for IDLE_AFTER_MS
    IDLE_AFTER_MS: 5000,
    FRAME_TOLERANCE_MS: 1.5, // a frame this close to due is drawn (timing jitter)
    ANALYSE_HZ: 30, // how often the visuals re-read each sound's analyser
    CAMERA_FPS: 30,
    TRACK_IN_WORKER: false, // hand/head detection in a Web Worker: smoother drawing but slower hand updates on iGPU laptops (NOTES.md); ?worker=1 to try
    WORKER_READY_MS: 15000, // the tracking worker must report ready within this, or the in-page trackers take over
  },
  // Anonymous usage analytics (ANALYTICS_PLAN.md)
  ANALYTICS: {
    ENABLED_IN_DEV: false, // true (or ?analytics=debug) to send from `npm run dev`
    QUEUE_MAX: 50, // calls buffered before posthog-js has loaded
    ENGAGED_AFTER_S: 120, // 'session_engaged' fires once after this much visible time
    PARAM_THROTTLE_MS: 2000, // one 'param_adjusted' per parameter per window
    SHORTCUT_ONCE: true, // one 'keyboard_shortcut_used' per key per session
    OPT_OUT_KEY: 'gsam.analyticsOptOut',
    MAX_STRING: 64,
  },
};
