# Notes

## Decisions beyond the plan (MVP)
- Git repo initialised in this folder; hand model file is committed (7.8 MB) so a fresh clone works.
- **Grab offset:** on grab, the source keeps its offset from the hand and eases to the hand over ~0.35 s, so it never jumps. (`controller.js`)
- Mouse simulator maps the pointer to the stage's plot area (not the full canvas) so the cursor sits under the mouse.
- Camera card is top-right and click-through so it never blocks the stage.
- Stage and UI are animated (ripples, glows, springy buttons, cross-faded hints); `prefers-reduced-motion` is respected.
- `src/input/mouseSimulator.js` imports `tests/fixtures/handFixtures.js` (as the plan suggests) so real feature extraction runs on fake hands.
- Not in MVP: left-hand gestures (select/adjust/fist), swipe, extra tracks, upload, 3D scene, calibration, study tools.

## Phase 3–4 decisions
- Mouse-mode swipe needs `Alt` held, so mouse flicks don't change track.
- The 3D scene is a lazy-loaded inset card; `V` swaps it with the 2D map (a morph), because mouse-mode interaction lives on the 2D canvas.
- Auto Light-mode fallback: render fps < 20 for 8 consecutive half-second samples (after the first 6 s). In camera mode render fps is tied to tracking time (detection runs synchronously), so slow tracking can trigger it.
- Calibration saves the whole MAP to `localStorage` (`gsam.calibration`); Reset deletes it.
- A tight left fist may be read as a left pinch (risk, untested on real hands).

## Phase 5 decisions
- Screen-off key is `X` (not `B`) because `F`/`B` answer the front/back block.
- `Enter` = give up the current task, `Esc` = stop the run (the plan was ambiguous).
- Tasks start from a fresh Demo Band each time; T4 is on "Drums", T3 on "Pad".
- Task time = time to first reach tolerance (the one held for 1 s).
- Localization: the beep replays every 2.2 s until answered; response time counts from the first play.
- Study logging only records after a study run starts (or SUS is submitted); Clear log empties it.
- The localization response uses the right-hand cursor azimuth at pinch time; in screen-off mode a spatial "pointing" blip plays at the cursor every 0.5 s.

## Needs a human (camera + headphones)
- Whether `HANDEDNESS_SWAP` must be flipped.
- Tracking fps / GPU vs CPU delegate on real hardware.
- Pinch thresholds (`PINCH_ON/OFF`) and mapping ranges feel.
- Audible checks: stems from different directions, no clicks while moving, HRTF vs stereo difference.

## Tuned values
- `HANDEDNESS_SWAP` flipped from `true` to `false` (hands were reported swapped on the first real camera test).

## Head tracking add-on (core, H1–H3)
- Optional add-on in `src/addons/headTracking.js`, loaded with a dynamic import on first `T`. Off at every start. While on, only `FaceLandmarker` runs and the app is in mouse input; off restores the previous input mode (`src/mapping/trackingMode.js`).
- Sounds keep room coordinates; `SoundSource._applyPosition` converts them to head-relative ones, so HRTF, stereo and one-shots share one path. The `AudioListener` is not used.
- It recentres automatically each time it is switched on (the neutral pose is also saved in `localStorage` key `gsam.head`), and with `Z`. While centring (~0.8 s) sounds rest straight ahead.
- Test without a camera with the URL flag `?headsim` (instead of the debug checkbox in the plan): `Q` / `E` turn a fake head.
- Study runs force it off. The plan's optional "head tracking in this run" checkbox and the head-tracked localization condition are not built.
- **Needs a human:** axis signs (`matrixToPose`), face tracking ms and fps on real hardware, how the delay feels, tuning `CONFIG.HEAD`.

## Head tracking add-on (H4–H6)
- **Lean:** head position × `LEAN_GAIN` (clamped to `LEAN_MAX_M`) feeds the room→head conversion. Position (not angles) re-centres slowly while facing the screen. HRTF is flat below 1 m, so `nearGain` adds 1/d relative to the room distance (no jump when the add-on turns on). Simulated head: hold `W`.
- **Look to listen (`L`):** `src/mapping/attention.js`. Cone 18°, exit 25°, dwell 500 ms, +3 / −3 dB with a 250 ms ramp (`attentionGain` node after each source's analyser, so the visual levels aren't ducked). It pauses while grabbing, adjusting, in a study run, and for 3 s after a panel click; it only changes focus after the dwell.
- **Room ambience:** each source sends `ROOM.SEND × amount` from before its panner into one shared convolver (1.2 s noise impulse); the return is not panned. Default 0. Immersive mode sets 0.6 if the slider was at 0. The send level is a first guess and needs ears.
- **Inside view:** camera at the listener, 80° FOV, follows 35% of yaw/pitch, none with `prefers-reduced-motion`; it eases between outside and inside. Edge glows use the colour of the loudest out-of-sight source on each side. Choosing Inside also swaps the 3D view to the large slot.
- **Immersive (`I`):** needs head tracking (turns it on, and off again on exit if it started it). The mouse can't move sounds while the 2D map is hidden. Full screen is requested but optional: if refused it is still immersive.
- **Introduction:** shown once (`gsam.headIntroSeen`) after the first `T` / panel switch-on, not in immersive mode. It mutes all but the first stem and puts one straight ahead, and restores positions and volumes from the store afterwards.
- Not built: head-tracked localization condition, the study checkbox, a Web Worker for face tracking (only needed if H1 timing on real hardware is poor).
- **Needs a human:** everything above that is about how it sounds or feels: near gain, room level, dwell and boost, camera follow amount, comfort.

## Immersive plan (IMMERSIVE_PLAN.md): V0, V1, V2 and a first slice of V3
- **Replaces** the "Inside view follows 35%" decision above. `INSIDE.FOLLOW` is gone. `src/mapping/viewPose.js` (pure, tested) computes camera and listener from the same inputs: `cameraYaw = LOOK_GAIN × deadzone(headYaw) + manualYaw`, `listenerYaw = cameraYaw + headYaw`. `headTracking.js` only reports the pose; `main.js` calls `engine.setListenerPose(view.listener)` and gives `view` to the 3D scene. Look-to-listen uses the screen-centre direction inside, the head direction outside.
- Look around without head tracking: drag empty space in the 3D view, double-click or `Z` recentres. Tunables in `CONFIG.HEAD.VIEW` (start values: gain 1.5, pitch 0.6, dead zone 3°, FOV 60, max horizontal 90°). **Needs a human:** tune `LOOK_GAIN` between 1 and 2 and check comfort.
- Bugs fixed: `S` no longer drops the room send; immersive mode never auto-drops to Light mode; the 2D map, camera overlay and scope are skipped while immersive.
- 3D split into `src/visuals/three/` (`renderer.js` ACES + half-res bloom, `cameraRig.js`, `soundObjects.js`, `worlds/stillLake.js`). Colour is the sound's own hue; shape depends on the stem name (pulse, ring, cloud, shard, default orb).
- **Not done yet:** V0 timing in the debug view and before/after screenshots, `HUMAN` fps checks; V1 needs the real-hardware head tracking check first; V2 greyscale review; the rest of V3 (aurora, hills, other worlds, picker, cross-fade), V4–V7. Draw-call and CPU budgets not measured.

## DJ Space world
- `src/visuals/three/worlds/djSpace.js` (default; `N` or the "Space" switch in the head panel toggles with Still Lake, `store.world`). A club: front, side and rear speaker stacks whose woofers pump with the bass; wave rings leave each speaker on bass hits; three waveform ribbons (across the stage, two circling the listener); a spectrum wall behind the booth; a tiled dance floor with a shockwave on each hit; sweeping lasers; haze; booth with spinning decks.
- `scene3d.js` measures the master output once per frame (`analyse`: bass / mid / high, wave, 48 log bands, bass-hit timing) and passes it to the active world as `audio`. Worlds are built on first use and hidden otherwise.
- Colours are HDR (>1) for the bloom; an early version washed out to white, so intensities were cut. **Needs a human:** look at it on real music and tune intensity, and check draw calls and fps (the club has more objects than the 80-draw-call budget; not measured). Not built: cross-fade between worlds, reduced-motion review of the floor shockwave, any link between speaker positions and the audio (the speakers are scenery; sounds are still the four stems).

## Demo recording (RECORDING_PLAN.md): R1–R5 built
- **Audio:** `engine.getRecordStream()` connects a stereo `MediaStreamAudioDestinationNode` after the master analyser (lazy, disconnected on stop). The mic, when ticked, goes only into that node (`engine.recordDest`), never to the speakers.
- **Video:** `src/record/recorder.js` (`getDisplayMedia`, current tab) or the stage-only fallback `src/record/stageCapture.js` (1280×720 canvas redrawn after the 3D render each frame, because WebGL canvases are only readable right after render).
- **Decision:** the countdown runs **after** the recorder starts (picker first), so the 3-2-1 card is captured as the title card the plan asks for. `Esc` during it cancels and discards the footage (`recorder.cancel()`).
- **Fallback:** used automatically when `getDisplayMedia` is missing; after a cancelled picker a toast offers it and the next `R` uses it.
- **Demo HUD:** `src/ui/hudText.js` (pure, tested) + `src/ui/demoHud.js`. Last-changed setting comes from `controller.lastChange`, set inside `setParam` so gestures and sliders share it. Azimuth is limited to ±90° by the map, so "behind" only appears if that range is ever widened.
- **Needs a human:** the whole of TESTING.md "Demo recording" (media APIs aren't mocked); fps cost while recording; mic echo with open speakers; whether labels sit well in both layouts.

## Interface rework (UI_PLAN.md): steps 1–6
- **Layout decision:** a full-width top toolbar for everyday actions, a slim right panel with only Sounds + Tone, and a tabbed Settings drawer (`,`) for the rest. The drawer overlays the right column only, so the stage stays visible. Every element `id` was kept, so almost no logic changed: controls were moved, not rewritten. `scripts` were not touched.
- **Contrast:** tokens `--muted` (#aeb6cc), `--edge` (#7a84a3) and `--danger` replace 8%-white outlines and the 70% opacity on `.muted`. `tests/contrast.test.js` computes WCAG ratios from the `:root` block, so changing a token that breaks a rule fails the test. Colours *outside* `:root` (e.g. `rgba` backgrounds, the canvas drawings, the 3D scene) are not covered.
- **Hints:** `src/ui/hintText.js` (pure, tested) picks the bottom instruction by input mode; mouse mode shows key/mouse tips instead of the five hand badges.
- **Behaviour changes to know about:** Play moved from the panel to the toolbar with a text label; "Camera | Mouse" is now "Hands | Mouse"; the track list, 3D/Stereo, input and Record controls are no longer in the side panel; the Record button's mic options are in Settings → Recording.
- **Verified:** build and all tests pass; I looked at the toolbar, panel, drawer and bottom bar in a real browser in mouse mode at about 1568×720. **Not verified:** camera mode, the head-tracking and study screens inside the drawer, narrow widths (the toolbar wraps by CSS only), the 3D-swapped layout with the drawer open, screen-reader behaviour, and the welcome tip. Those need the checklist in TESTING.md.

## DJ features (DJ_PLAN.md): D0–D7 built
- **Structure:** `src/dj/djController.js` hosts features (`dj.use`): transport, vis, legend, spin, room, mixer. Settings are schema-driven in `src/state/djSettings.js` (saved as `gsam.dj`; saved mixes `gsam.djmixes`). `dj.active` returns neutral defaults during a study run, so every DJ control is locked and neutral there (drawer and deck are `inert`; the 3D room uses `NEUTRAL_ROOM`).
- **Timeline/speed:** the music clock is `audio/transport.js`; buffer sources cannot seek, so a jump starts a new source and cross-fades the old (`SoundSource.restartAt`). Speed changes `playbackRate` (tape style: pitch moves too). The timeline follows the nominal speed clock.
- **Sensitivity:** shared shaping for the 3D scene and the 2D scope (`visuals/reactivity.js`). Reduced motion caps sensitivity at 100%.
- **Orbit:** adds a small angle to each sound's azimuth per frame, so dragging, paths and grabs keep working; a held sound is skipped. It is never restored as "on" after a reload, and reduced motion limits it to 10°/s. Sounds behind the 2D map are pinned to its edge, faded and marked "(behind)".
- **Avatar:** corner picture-in-picture is top-left (the 2D card covered other corners). Headphone cups glow from left/right ear analysers.
- **Room styles (D6):** styles switch **live** (uniforms and visibility) rather than rebuilding the world through the fade, which was not needed. Choosing a style also sets its colour set and its list of parts (written explicitly into `room.comp`). `roomStyles.js` holds the data; `djSpace.js` has the new parts (crowd, disco ball, moving lights, LED screen, strobe). The strobe is off by default and goes through `flashLimiter` (≤3/s; none in reduced motion). `lightened()` is ready for a governor but is **not wired to the frame-rate governor yet**. The plan's split of `djSpace.js` into a folder was not done.
- **Mixer (D7):** `audio/masterFx.js` sits between the sounds bus and the limiter; when all settings are neutral the sound takes a direct path around it. Per-sound mute/solo/volume use a `chan` gain in each `SoundSource`, kept in memory only (not saved). Echo length follows tempo × deck speed. Hot cues are per track name. Keys: `P` opens the Mixer, `Shift+1/2/3` kill low/mid/high.
- **Needs a human:** listen to the EQ, filter, echo and flanger on real music (only the maths and wiring are tested); fps with the busiest styles; strobe review; mix recording captures effects because the record tap is after the master chain (not listened to).
- **Not built:** D8 stretch items; echo freeze and per-sound echo send; guide/tour for the mixer.

## Connected interface (UX_PLAN.md): U0–U8 built
- **Structure:** top bar, tool rail + one panel, picked-sound card, Setup. All element ids from before are kept, so most logic did not change. The DJ features still call `dj.drawer.addPage(id)`; `src/ui/toolPanels.js` answers that call and puts each old page into its tool (`motion`→Move, `mixer`→Mix, `room`→Room, `visuals`→Lights). `djDrawer.js` is gone. Deck orbit and sensitivity controls moved into Move and Lights, so the deck is about time only.
- **Picked sound = `focusedSourceId`.** No new store slice was needed. `src/ui/soundCard.js` reads it every frame (writes only on change) and drives Mute / Solo through the mixer feature (`channel`, `toggleChannel`) and Orbit through `toggleOrbitPatch` in `src/ui/links.js` (pure, tested). The "Focused / All sounds" tone switch was removed; `applyToneTo` stays in the store at `'focused'` because the controller reads it.
- **Setup:** the old `seg` controls became "choice cards" by CSS only (`.choice-seg`), so `setSeg` and all handlers are unchanged. Tab names changed to `control | hear | look | access | study`.
- **Watch mode:** its own store flag `watch`, separate from `immersive`. `actions.setWatch` hides the chrome with `.app.watch`, switches to the 3D view, and asks for browser full screen (falls back to in-window). It keeps **its own idle clock** from real pointer and key events: the shared `lastInputAt` is refreshed every frame while the mouse simulates a hand, so the island never faded when it used that.
- **Decisions that differ from the plan:** no double-click to enter Watch mode (double-click recentres head tracking); `I` still opens immersive mode rather than "Watch + head" (merging touches First Night and head tracking); the club speakers now **switch in** the 3D sound and DJ Space they need instead of showing a "needs…" offer; no `links.js` subscription layer, because each connection is applied where the change happens (`actions.setOutput`, the legend, the sound card, Watch mode); no search box in Setup; the tour has no separate on/off switch, only "Replay".
- **Verified in a real browser (mouse mode, ~1568×720 and a wider window):** all five tools open with their controls, card buttons, Watch mode enter / fade / return / leave with `F` and `Esc`, Setup cards and chips, the club-speakers flow, orbit marks, tour and help. **Not verified:** camera mode and head tracking with the new layout, real browser full screen (it was refused in the test browser), narrow windows below 1100 px, phones, screen readers, and the sound itself (this work changed the interface only).
- **Open:** Setup search; merge immersive into Watch; per-tool "locked" tooltips during study runs are only a dot on the rail; the Lights legend does not yet follow custom room colours.


## Listen to a tab (LIVE_AUDIO_PLAN.md): Phase 0 done (2026-12-05)
- **Test:** a throwaway page (not committed) shared a Chrome tab playing **Spotify web** with `getDisplayMedia({ video:{frameRate:1}, audio:{echoCancellation:false, noiseSuppression:false, autoGainControl:false, suppressLocalAudioPlayback:true}, selfBrowserSurface:'exclude', systemAudio:'exclude' })`. Chrome 150 on Linux (Fedora).
- **Q1 protected audio:** works. Spotify web's sound came through (peak level 0.45). No fallback to the Linux monitor input is needed as the main route.
- **Q2 stopping video:** the audio track stays live and loud after the video track is stopped (peak 0.64). So we can stop the video right away.
- **Q3 local silence:** `suppressLocalAudioPlayback` is accepted (`getSettings()` reports `true`), and the Spotify tab went silent for the listener. So "Hear it here" will not double the sound.
- **Q4 delay:** `baseLatency` 10.7 ms and `outputLatency` 48 ms; the track reports `latency` 0.021 s. With both copies audible, no echo was heard. **Not measured** precisely. The listener could not tell, so the delay is small; measure it before promising a number.
- **Q5 plain stream:** a `MediaStreamAudioSourceNode` made from the stream works with no hidden audio element.
- **Track details to know:** label is `Tab audio`; 2 channels, 48 000 Hz, 16 bit; `deviceId` looks like `web-contents-media-stream://…`. The label does not contain the tab's title, so the live track is named **Live sound**.
- **Plan impact:** all five answers are good, so Phases 1 to 4 go ahead as written. Phase 7 (Linux monitor input) stays optional, for Spotify in Firefox or the desktop app.

### Phase 2 audit: what assumes a track is a file in memory (2026-12-05)
| Where | Assumes | Live sound needs |
|---|---|---|
| `SoundSource` constructor, `restartAt`, `position`, `_applyRate` | an `AudioBufferSourceNode` with a buffer, a length, seek and playbackRate | `live` flag: no buffer source, `position()` is 0, `restartAt` and rate changes do nothing |
| `engine.loadTrack` | every stem has a `buffer`, and the transport is built from the longest one | live tracks get `transport = null` |
| `engine.position / duration / seek / setLoop / clearLoop / tickTransport` | a transport | already safe when `transport` is null (return 0 / do nothing) |
| `src/dj/transportFeature.js` (skip, seek bar, loop A/B, tick) | a duration above 0 | **Phase 3:** lock the deck while live (division by a zero length gives NaN; the engine ignores it, but the bar must be disabled) |
| `src/dj/mixerFeature.js` (beat jump, hot cues) | a playhead | **Phase 3:** disable while live |
| `engine.makeBurst` | the Test Noise track's buffer | no change (it looks the track up by name) |
| Pitch slider and deck speed | `playbackRate` | **Phase 3:** disable for the live sound |
| Echo length in the master effects | tempo × deck speed | no change (speed stays 1) |
| `src/main.js` `setTrack`, `changeTrack`, track select | tracks are known when the app starts, and uploads are added with `addUploadedTrack` | **Phase 3:** add the live track the same way; `stopLive` must switch to the previous track |
| Stage / room visuals | one analyser per source | no change: the live source has its own analyser like any other |

- **Echo report (2026-12-05):** the first real use of **Hear it here** gave an echo (the song twice). Cause: the mode was switched while sharing with `applyConstraints({ suppressLocalAudioPlayback })`, which was never confirmed in a browser (Phase 0 only tested it at the moment of picking). The switch now stops the capture and asks for the tab again with the right setting, the one path that was confirmed. `setSilenceTab` was removed. If an echo is still heard, check which mode is on: in **Just visualize** nothing from the studio should play.
- **Reverb on every track (2026-12-05):** every sound has always started with the Reverb control at 15% (a 2.5 s noise tail, `PARAMS.reverb.default`), so a real MP3 sounded as if it had a room smeared over it. Not caused by the live-tab work. Songs you add and live tabs now start at `CONFIG.IMPORT_REVERB` = 0 through `track.defaults`; the built-in demos keep 15%, and Reset goes back to the track's own start (`engine.paramDefault`). Checked in a browser: an imported file had wet 0 and dry 1, the demo wet 0.15. **Not verified by ear.** Room ambience (Room tool) and the mixer echo were already off by default.
- **Echo hunt (2026-12-05), after the reverb fix:** the echo was still reported when playing another tab (Spotify web, Chrome 150, Fedora, headphones). **No cause was found in the studio's code**, and none was invented. What was checked:
  - *Code paths:* every way a live sound is made (`beginLive`, `setLiveHear` re-pick, `setTrack`, `stopLive`, `liveEnded`) stops the old live source before a new one exists; only one `MediaStreamAudioSourceNode` per capture; `hear` reaches `SoundSource` through `engine.liveHear`; the gate sits after the analyser on both the orbs and the club-speakers paths; the room send is 0 when not hearing; `selfBrowserSurface:'exclude'` keeps the studio's own tab out of the picker, and Window/Screen shares carry no audio on Linux, so a feedback loop is not possible.
  - *Measured in Chrome (click test):* a 1 ms click fed through a fake live stream (`MediaStreamAudioDestinationNode` → `addLiveTrack` → `loadTrack`) and recorded after the master analyser. **Hear it here, defaults:** one click, nothing after it above −50 dB (same as a normal buffer track). **Just visualize:** total silence, on the orbs path and on the club speakers. **Room ambience 0.6** (what Immersive mode turns on when the room is 0, and what the Club/Forest/Cathedral scenes set): a room tail around −37 dB for about 120 ms. **Club speakers:** one click, no repeat.
  - *So the remaining causes are outside the default sound path:* (1) the shared tab still audible in Hear it here (two copies about 50 to 70 ms apart sound like a slap echo), (2) Room ambience switched on by Immersive mode or a scene, (3) the mixer Echo, which is saved between visits.
  - *Added to find out which:* `startLiveCapture` now reads the audio track's `getSettings()` (`cap.silenced`: true, false or null). If Chrome reports the tab was **not** silenced in Hear it here, a warning toast says so. `engine.liveDiagnostics()` + `liveEchoRisks()` list what is on (tab silenced, live sounds, gate, reverb, room send, room, mixer echo, track and output latency); they show in the debug panel (`D`) and once in the console (`[live] echo check`) a second after the tab is picked.
  - **Not verified:** a real tab (needs a human at the picker), so whether Chrome keeps the tab silent through the re-pick is still only known from Phase 0.
- **Usage analytics with PostHog (2026-12-06):** built from [ANALYTICS_PLAN.md](ANALYTICS_PLAN.md). **Deliberate exception to "no new dependencies":** `posthog-js` 1.457.11, pinned exactly, lazy-loaded after first paint (own chunk). All PostHog code lives in `src/analytics/analytics.js`; the allow-list, throttle and session counters are pure (`src/analytics/events.js`, tested in `tests/analytics.test.js`). Anonymous, no cookies (localStorage), no autocapture, no session replay, IP discarded on the PostHog side. Events go through `/ingest` (`vercel.json` rewrite to the **US** cloud). The key is `VITE_POSTHOG_KEY`: it is in `.env.local` (git-ignored) and must also be set in **Vercel → Environment Variables**, or production sends nothing. Off in `npm run dev` (use `?analytics=debug` to test), off with no key, off when opted out (Setup → Privacy, or the landing footer), off with Do Not Track / Global Privacy Control, and off while a study run is going.
  - *Differs from the plan:* `calibration_completed`, `tour_completed`/`tour_skipped` and `room_changed` are not sent (the tour has no end callback yet, and the room is counted in the session summary instead). `tour_started` only fires from Setup → Quick tour, not the automatic first-run tour. The app starts itself in mouse mode, so `entry_mode` is set when someone enters Immersive mode (hands/head/mouse), not at start.
  - *Not verified:* events arriving in PostHog (needs a deploy with the key set); the US/EU choice was a guess. If the project is on the EU cloud, change the three hosts in `vercel.json` and `VITE_POSTHOG_UI_HOST`.

## Lighter on the laptop (PERF_PLAN.md): P1–P4

### Perf baseline (P0)
**Not measured yet:** this needs the user's laptop, Chrome's Task Manager and the debug panel (`D`); it can't be done from the build machine. Fill in the "before" columns from a commit before `Perf 1` (e.g. `fa3489c`) and the "after" columns from the latest one.

Screen refresh rate: ___ Hz

| Scenario | Render FPS before / after | Tab CPU % before / after | GPU proc % before / after | trackMs before / after | Tier |
|---|---|---|---|---|---|
| Landing page, top, idle | | | | – | – |
| Studio, mouse mode, 3D, demo playing | | | | – | |
| Studio, camera on, hand in view | | | | | |
| Studio, camera + head tracking | | | | | |
| Immersive mode, camera on | | | | | |
| Studio, paused, idle 10 s | | | | – | |

### P1: quick wins (2026-12-07)
- **Frame cap:** `src/perf/frameBudget.js` (`targetFps`, `createFrameGate`, tested in `tests/frameBudget.test.js`). The gate keeps an ideal schedule instead of "now minus last", so a 144 Hz screen alternates 2 and 3 refreshes and averages about 60 (a plain "skip if under 15.2 ms" would have given 48). It never runs ahead of the screen (a 60.1 Hz screen never drops a frame) and never bursts to catch up after a stall.
- **Idle rate, added to the plan's conditions:** the loop also stays at 60 while *anything moves by itself* (sound paths and Auto orbit keep moving when paused, detected by a change in the sum of all sound positions), during a world fade, in Watch mode, with head tracking on (turning your head moves the view), while a live tab is on, and during calibration or the head intro. Without these, those would have looked choppier at 30.
- **Governor:** keeps the old whole-frame feed (`dt`), which already equals ~16.7 ms at the cap on any screen; it is simply **not fed while idle**, so 30 fps on purpose is never read as slowness. The Light-mode fallback also ignores idle periods.
- **Blur:** removed `backdrop-filter` from the panels that stay over the canvas: the small map/scene view, camera badge, head intro, immersive HUD, immersive deck, and Watch mode's island, leave button and meters (the last three are not in the plan's list, but they sit over the live canvas for as long as Watch mode runs and already had 0.82–0.88 alpha). Backgrounds raised to 0.88–0.92. Kept on short-lived overlays (camera offer, tour, toasts, help, calibration and study cards, drop zone, recording badge).
- **GPU:** `powerPreference: 'default'`. **Landing wave:** runs only while on screen and the tab is visible. **wireTerrain.js** deleted (nothing imported it).

### P2: per-frame trimming (2026-12-07)
- **Starting tier:** `startTierFor` in `qualityGovernor.js` (tests in `qualityGovernor.test.js`). The scene is given that tier's settings as soon as it exists (it used to start at full detail and wait for the governor).
- **Analysers at 30 Hz:** `analyseDue` in `src/perf/frameBudget.js` (80 % of the period counts as due, so 60 fps gives every other frame despite jitter). Used by `SoundSource.getLevel()` (audio clock), the 3D orbs' frequency read (keeps the last `energy`/`treble`), and the mixer's master meter.
  - *Kept the same feel:* an analyser's `smoothingTimeConstant` applies per read, so the source analysers now use `0.6 ** (60 / ANALYSE_HZ)` (0.36 at 30 Hz), the same smoothing per second as 0.6 at 60 reads. The mixer meter's fall-off is now per elapsed 60 fps frame (`0.9 ** frames`), so it glides every frame between reads and falls at the same speed on any screen.
  - *Left at full rate:* the master scope and the 3D scene's master read (the waveform would visibly stutter; both read the same analyser in the same render quantum, so there is no double smoothing).
- **UI writes only on change:** `src/ui/changeOnly.js` (`setVar`, `setClass`, `setText`, `setStyle`, tested in `changeOnly.test.js`) remembers what it last wrote per element. Only used where nothing else writes the same property (checked with grep), since an outside write would make the memory stale. Applied to `ui.frame` (row level rounded to 2 decimals, focused/grabbed, camera card, slider rows, setting card, gesture chips, fps pill), the demo HUD bar, the legend and Watch mode meters; the head intro and the transport bar compare with the element directly (the transport bar's value changes about every 1/1000 of the song).

### P3: camera and delivery (2026-12-07)
- **Camera rate:** `frameRate: { ideal: 30, max: 30 }` (`CONFIG.PERF.CAMERA_FPS`). If a camera rejects it with `OverconstrainedError`, it is opened again without the rate, so such a camera still starts instead of showing "No camera found".
- **Cache headers (`vercel.json`):** `/models/*` and `/mediapipe/*` get `public, max-age=2592000, stale-while-revalidate=86400`. **When upgrading `@mediapipe/tasks-vision` or a model, caches will refresh within 30 days. If that's too slow, add a version folder to the path.** Also added, beyond the plan: `/assets/*` gets `max-age=31536000, immutable`; safe because Vite puts a content hash in every file name there.
- **Warm-up:** when the camera offer opens, `warmHandTracker()` fetches the hand model, `vision_wasm_internal.js` and `vision_wasm_internal.wasm` (the names the loader builds for a non-module load, read from the `@mediapipe/tasks-vision` 1.2.3 bundle) at low priority, plus the MediaPipe JS chunk. Costs about 22 MB for someone who says No; they are then cached for a later visit.
- **Not verified here:** disk-cache hits on a second visit (needs the Vercel deploy) and the faster camera start (needs a webcam).

### P4: tracking in a Web Worker (2026-12-07)
- **Files:** `src/input/tracking.worker.js` (one worker, both models), `src/input/workerTracker.js` (same `createHandTracker` / `createHeadTracker` interfaces as before; `main.js` and the head add-on only changed their import), `src/input/framePump.js` (pure: one frame in flight, drop never queue, `wanted`, strictly increasing timestamps, the once-only face sample; tested in `tests/framePump.test.js`). `handTracker.js` and `headTracker.js` are unchanged and are the fallback.
- **Worker format:** imported with `?worker`. The build bundles it as a classic IIFE (MediaPipe's loader needs `importScripts`). `npm run dev` serves it as a module worker; there the worker installs a small `importScripts` stand-in (synchronous XHR + indirect eval, allowed in workers) so dev exercises the same path.
- **Differs from the plan's message list:** models load with `load { kind, model }` / `unload { kind }` instead of `init { hand, face }` + `setFace`, so hand and head start and stop the same way. A model runs on a frame only if its tracker was polled in the last 250 ms, so the hand model doesn't run in mouse mode and the face model doesn't run once head tracking is off (matches today: the old trackers only ran when polled). Only `landmarks` (x, y, z) and the top `handedness` category come back (the builder reads nothing else); the face matrix comes back as a transferred `Float32Array`.
- **Frames:** `requestVideoFrameCallback` where available, else a `currentTime` check on each poll. `createImageBitmap(video)` is transferred; a frame stuck for over 1 s is given up on.
- **Fallback:** no `Worker` / `createImageBitmap` / `OffscreenCanvas`, `?worker=0`, a load error, or no ready within `WORKER_READY_MS` → the in-page trackers. A worker that errors later hands each tracker over to an in-page one. The worker is terminated when its last tracker closes. The debug panel shows `GPU (worker)` or `GPU (main)`.
- **Checked in Chrome (production build, `vite preview`, a canvas stream standing in for the webcam, no hands in view):** both models load on the GPU in the worker (hand + face in ~0.35 s from the HTTP cache); detection ~20–30 ms (hand) and ~15–20 ms (face) per frame in the worker; with the camera on, **render 60 fps, tracking ~29 fps, `GPU (worker)`**. With `?worker=0` the same scene showed **render 46 fps, `GPU (main)`**. Head tracking loaded in the same worker (`GPU (worker)`).
- **Not verified:** real hands and a real face (needs a webcam and a person), Firefox, and that no worker lingers after toggling (DevTools → Sources → Threads).

### P4 follow-up: worker tracking off by default (2026-12-08)
The user reported the app lagging *more* after P1–P4, only with the camera on **and** the 3D view running. Measured on the user's laptop (Intel Raptor Lake UHD iGPU, 12 cores, 60 Hz screen, HP True Vision webcam), Chrome, production builds, demo playing, a 12 s clip of the user's real hand replayed as the camera:

| Build | Render fps | Frames > 40 ms (12 s) | Hand detections/s | ms per detection |
|---|---|---|---|---|
| Before P1 (`fa3489c`) | 29–43 | 52 | 15 | ~35 |
| P4 worker, GPU delegate | 60 | 1 | ~8 | 60–90 |
| P4 worker, CPU delegate | 60 | 0 | ~9 | 60–90 |
| P4 worker, `VideoFrame` instead of `ImageBitmap` | 23–60 | 18 | ~7 | 70–560 |
| **In page (now the default)** | **~45, steady** | **3** | **15** | **~31** |

- **Finding:** with a hand in view, detection in the worker is about twice as slow as in the page, whichever delegate or frame type, so the hand is followed at half the rate with twice the delay. That is the lag. With *no* hand in view (the P4 check above) the worker looked fine; the landmark stage is what slows down there. Smooth drawing doesn't make up for hands lagging in a hand-controlled app.
- **Change:** `CONFIG.PERF.TRACK_IN_WORKER = false`. `?worker=1` turns the worker on for a page load, `?worker=0` off. The worker code stays for machines where it may help (untested: discrete GPUs, Apple silicon).
- **Detail tier doesn't fix the in-page hitch:** forcing medium or low detail gave the same ~45 fps; the hitch is the ~30 ms detection itself, one per camera frame.
- **The webcam delivers 15 fps**, although `getSettings()` reports 30 (`exposureMode: continuous`: it slows down to gather light). Hand updates are capped at 15/s by that, in every build. More light on the hands should raise it.
- **Plan assumptions that don't hold on this laptop:** 60 Hz screen (the frame cap gains nothing), one GPU (`powerPreference` changes nothing), a 30 fps-max webcam (the camera cap changes nothing). Mouse mode was 60 fps with ~3 ms of work per frame before and after.
- **Bug, not fixed:** in `npm run dev` the worker fails to start (`ModuleFactory not set`: the module-worker `importScripts` stand-in doesn't satisfy the loader) and falls back to the page. Harmless while the worker is off by default; fix it before turning the worker on again.
