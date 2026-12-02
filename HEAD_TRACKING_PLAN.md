# Plan: Head tracking and immersive mode (optional add-on)

> **Status (2026-12-02):** H1–H6 are built and committed; H7's study forcing-off and docs are done. Not built: the study checkbox, the head-tracked localization condition, and the Web Worker fallback. Everything that depends on how it sounds or feels still needs a person with a camera and wired headphones. Differences from this plan are in `NOTES.md`: `?headsim` URL flag instead of a debug checkbox; Room slider defaults to 0 with `SEND` 0.3; the introduction runs only from the switch, not from immersive mode.

**Head tracking is an optional add-on with an on/off switch. While it is on, the camera is used only for the head, and hand tracking is paused.** Sounds are then moved with the mouse, keyboard and side panel. Switching it off brings hand gestures back exactly as before.

Today every sound is fixed to the listener's head: turn left, and the whole mix turns with you. This plan uses the existing webcam to track the head, so that sounds **stay where they are in the room**. It then builds on that with leaning towards sounds, "look at a sound to bring it forward", room ambience, a view from inside the scene, and a short first-run introduction.

It follows the rules in [IMPLEMENTATION_PLAN.md §0](IMPLEMENTATION_PLAN.md): work phase by phase, run `npm run build` and `npm test` after each phase, keep tunable numbers in `src/config.js`, add no new npm dependencies, and record decisions in `NOTES.md`. Stop for the human checks at the end of each phase.

**It replaces the head-tracking sketch in IMPLEMENTATION_PLAN.md (Phase 6 A).** The three differences are explained in §2: where the rotation is applied, how often the face is tracked, and how many axes are used.

---

## 0. What the user should experience

1. They put on headphones, switch on **Head tracking** and look at the screen. A single sound plays in front of them.
2. They turn their head left. The sound stays at the screen, so it moves towards their **right ear**.
3. They press `T` to switch head tracking off and on. The difference is obvious.
4. They drag a sound with the mouse, put it somewhere in the room, and turn to face it. It comes forward in the mix.
5. They lean in, and it gets closer.

Phases H1–H3 deliver steps 1–3 and are the **core**. If time runs out, ship those and stop.

---

## 1. Facts already checked (2026-12-02)

| Question | Answer |
|---|---|
| Do we need a new dependency? | **No.** The installed `@mediapipe/tasks-vision` includes `FaceLandmarker` and `outputFacialTransformationMatrixes`. |
| Is the face model available? | **Yes.** It is 3.76 MB, and the URL in H1 returns 200. |
| Where does video processing happen? | On the device, as with hand tracking. No video leaves the browser. |
| Does tracking block the main loop? | **Yes.** `detectForVideo` is synchronous, and the app switches to Light mode below 20 fps. Running only one tracker at a time keeps the load close to today's. |
| Would moving the Web Audio listener be enough? | **No.** `StereoPannerNode` ignores the listener, so Plain stereo would not respond. |
| Does leaning closer than 1 m make a sound louder in HRTF mode? | **No.** `refDistance` is 1 and the `inverse` model clamps below it. H4 handles this. |
| Is reverb already spatial? | Each source's reverb goes through that source's panner, so the "room" comes from a single point. H5 adds a surrounding room. |
| Baseline | 59 tests in 9 files pass. |

**Not checked yet, because it needs a person, a camera and headphones:** the axis signs of the face matrix, the time cost of face tracking on real hardware, and how the delay feels.

---

## 2. Decisions (fixed, don't re-decide)

| Topic | Decision | Reason |
|---|---|---|
| Coordinates | Source `az/el/dist` in the store are **room** coordinates and never change when the head moves. | The 2D map, sliders, grabbing, study tasks and logs keep working. |
| Where rotation is applied | Inside `engine`: convert each source from room to **head-relative** coordinates, then set its panner. `AudioListener` stays at its default. | One path for HRTF, stereo and one-shots. It also avoids browser differences in listener `AudioParam` support. |
| Packaging | Optional add-on. `main.js` talks to one entry module, `src/addons/headTracking.js`, loaded with a dynamic `import()` when the switch is first turned on. While off: no face model download, no tracking cost, no change in sound. | The core app can't be slowed down or broken by it. |
| Who uses the camera | **One tracker at a time.** Head on = only `FaceLandmarker` runs. Head off = only `HandLandmarker` runs. The hand tracker stays loaded but isn't called, so switching back is instant. | Full tracking speed for the head, and hands can't interfere. |
| Controls while on | The existing mouse simulator takes over: drag to move, wheel for distance, plus keyboard and side panel. Hand gestures and hand calibration are unavailable, and the panel says so. | Reuses controls that already exist. |
| Switching input | Turning on remembers `inputMode`, releases any grab, and switches to mouse. Turning off restores the remembered mode. Choosing **Camera** input (or `M`) while on turns head tracking off first. | There is always one clear owner of the camera. |
| Moving a sound | Mouse positions are room positions. A grabbed sound stays at the cursor when the head turns. | Matches the fixed 2D map. |
| Axes | Yaw, pitch and roll from H2. Position (leaning) in H4. | Yaw matters most. The other axes come from the same matrix at no extra cost. |
| Tracking rate | Every new video frame. | 15 Hz head tracking feels laggy, and no other tracker competes for time. |
| Default state | **Off on every start.** Only the neutral pose and "introduction seen" are remembered. | It's an add-on, so hand control stays the main experience. |
| Face lost | Hold the last pose for 2 s, then ease to neutral over 1.5 s. Blend over 200 ms when the face returns. | Turning far or touching the face hides it. Snapping would break the illusion. |
| Useful range | Design for about ±45° yaw. Show an "edge of range" hint beyond that. | A webcam loses the face on large turns, and the user can't see the screen anyway. |
| Recentring | Manual with `Z`. Automatic only for position, very slowly. | Auto-recentring yaw would make sounds drift while someone deliberately looks to the side. |
| Head gestures (nod, shake) | **Out of scope.** | People bob their heads to music, so false triggers would be constant. |
| Study | Off during all study runs unless explicitly enabled (H7). | Existing conditions must stay comparable. |
| Shortcuts | `T` head tracking, `Z` recentre, `I` immersive mode. Hold `Q` / `E` to turn a simulated head when there is no camera. | All are free. `R` is reserved by [RECORDING_PLAN.md](RECORDING_PLAN.md). |

---

## 3. How it works

```
switch OFF:  webcam → HandLandmarker → gestures → controller → sources (as today)

switch ON:   mouse / keyboard → controller → room positions (store) ────────┐
             webcam → FaceLandmarker → headPose → HeadFilter → pose ────────┤
                                                                            ▼
                                        engine: worldToHead(source, pose) per source
                                                                            ▼
                                              panners → headphones
                                  pose also → 2D map marker, 3D head, inside view
```

### 3.1 Pose convention

The app uses: listener at the origin facing −Z, +X right, +Y up. Define:

- `yaw` > 0: user turns to **their right**
- `pitch` > 0: user looks **up**
- `roll` > 0: user tilts towards **their right shoulder**
- `x, y, z`: head movement in metres from the neutral position. Leaning towards the screen is **−z**.

Angles are in degrees at module boundaries, matching `az` / `el`.

### 3.2 Matrix to pose (pure, `src/mapping/headPose.js`)

MediaPipe's 4×4 matrix `m` is expected to be column-major, in **unmirrored** camera space (+X image right, +Y up, face pointing to +Z, centimetres). Turning camera space by 180° around Y gives app space, so `(x, y, z) → (−x, y, −z)`. Do not mirror anything else.

```js
forward = normalize([-m[8],  m[9], -m[10]])
up      = normalize([-m[4],  m[5], -m[6]])
position = [-m[12], m[13], -m[14]] / 100          // metres

yaw   = atan2(forward.x, -forward.z)
pitch = asin(clamp(forward.y, -1, 1))
r0    = [cos(yaw), 0, sin(yaw)]                   // level right-hand direction
roll  = atan2(dot(up, r0), dot(up, cross(r0, forward)))
```

Then subtract the neutral pose stored by recentring. Subtracting angles rather than composing rotations is accurate enough in the ±45° range, and it keeps "turn" horizontal when the webcam looks up or down at the user.

If a sign is wrong on real hardware, fix it **here only**, and add the observed matrix as a test fixture.

### 3.3 Room to head (pure, same file)

```js
forward = [sin(yaw)cos(pitch), sin(pitch), -cos(yaw)cos(pitch)]
right, up = level right and up vectors for yaw/pitch, rotated by roll
v = sourcePosition - headPosition
headRelative = [dot(v, right), dot(v, up), -dot(v, forward)]
```

Check by hand: yaw = −30° (left) with a source at `(0, 0, −1)` must give **x = +0.5**, i.e. towards the right ear.

Plain stereo uses `pan = x / hypot(x, z)`, guarded near zero. This equals today's `sin(az)` when the pose is neutral.

### 3.4 Delay budget

| Stage | Expected (estimate, measure in H1) |
|---|---|
| Camera exposure and delivery | 30–70 ms |
| Face detection (hands paused) | 5–20 ms |
| Wait for next animation frame | 0–16 ms |
| Audio parameter smoothing | ~15 ms |
| Browser and wired headphone output | 10–40 ms |
| **Total** | **~60–160 ms** |

People start to notice head-tracking delay somewhere below 100 ms, so slow and medium turns should feel solid while fast flicks will trail slightly. Four things help:

1. **Prediction.** Extrapolate from filtered angular speed by `LOOKAHEAD_MS` plus the age of the sample, capped at `MAX_PREDICT_MS`.
2. **No prediction when still.** Fade it in between 10 and 40 °/s, so noise isn't amplified.
3. **Faster audio smoothing** for head movement (`RAMP_TC` 0.015 instead of 0.03).
4. **Updating every animation frame**, not only when a new camera frame arrives.

Bluetooth adds another 150–300 ms that prediction can't hide, so the introduction asks for wired headphones.

---

## 4. Config

```js
HEAD: {
  STORAGE_KEY: 'gsam.head',
  SMOOTH_ROT: { minCutoff: 1.5, beta: 0.05, dCutoff: 1.0 },   // input in degrees
  SMOOTH_POS: { minCutoff: 0.8, beta: 0.5, dCutoff: 1.0 },    // input in metres
  LOOKAHEAD_MS: 40,
  MAX_PREDICT_MS: 80,
  PREDICT_SPEED: [10, 40],        // deg/s, fade-in range
  RAMP_TC: 0.015,
  HOLD_LOST_MS: 2000,
  EASE_NEUTRAL_MS: 1500,
  REACQUIRE_MS: 200,
  MAX_JUMP_DEG: 35,               // larger jump between samples = suspect
  MAX_JUMP_FRAMES: 3,             // accept it if it persists this long
  RANGE_WARN_DEG: 45,
  RECENTRE_HOLD_MS: 800,
  POS_RECENTRE_TC_S: 60,
  LEAN_GAIN: 2.5,
  LEAN_MAX_M: 0.6,
  MIN_DIST: 0.25,
  NEAR_GAIN_MAX: 1.5,
  ATTENTION: { CONE_DEG: 18, EXIT_DEG: 25, DWELL_MS: 500, BOOST_DB: 3, DUCK_DB: -3, TC: 0.25 },
  ROOM: { SEND: 0.12, SECONDS: 1.2, DECAY: 3 },
  SIM_TURN_DEG_S: 60,
}
```

These are starting values. Tune them with the debug sliders (H2) and record changes in `NOTES.md`.

---

## 5. Phases

### Phase H1: Track the head (½–1 day, core)

- [ ] Download the model to `public/models/face_landmarker.task` and commit it, like the hand model:
  `https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task`
- [ ] `src/mapping/headPose.js` (pure): `matrixToPose(m)`, `subtractNeutral(pose, neutral)`, `worldToHead(p, pose)`, `NEUTRAL`.
- [ ] `src/input/headTracker.js`: same shape as `handTracker.js` (lazy import, GPU then CPU, strictly increasing timestamps, skips repeated video frames, `stats`, `close()`). Options: `numFaces: 1`, `outputFacialTransformationMatrixes: true`, `outputFaceBlendshapes: false`. `getSample(now)` returns `{ t, pose | null }`.
- [ ] Load it on first use, not at Start. If it fails, show a toast, turn the switch off and restore hand tracking.
- [ ] `src/mapping/trackingMode.js` (pure): given the head switch, input mode and camera availability, returns which tracker runs (`'hands' | 'head' | 'none'`), which input is active, and what to restore when switching off.
- [ ] `src/addons/headTracking.js`: entry module with `enable()`, `disable()`, `update(now)` and `recentre()`. `main.js` calls `tracker.getFrame` only when `'hands'` is selected and `update` only when `'head'` is.
- [ ] If the app was started without a camera, the switch asks for camera access. If it's refused, show the existing camera message and leave the switch off. Keep this separate from `hasCamera`, which also means the hand tracker is ready.
- [ ] Basic On/Off switch in the side panel and the `T` key.
- [ ] Debug view (`D`): raw yaw / pitch / roll, position, face-tracking ms, and which tracker is running.

**Done when:** tests pass. `HUMAN`: turning right gives positive yaw, looking up gives positive pitch, tilting to the right shoulder gives positive roll, and leaning in gives negative z. Record fps and tracking ms with the switch off and on. Turning it off brings hand gestures back immediately.

### Phase H2: Make it steady (½–1 day, core)

- [ ] `src/filters/headFilter.js` (pure, time passed in): reuses `OneEuroFilter` for each axis. `push(sample)` and `poseAt(now)`, which handles prediction, outliers, hold, ease to neutral and reacquire (§2, §3.4).
- [ ] Status from the filter: `'tracking' | 'holding' | 'lost'`.
- [ ] Recentring: `Z` averages the pose over `RECENTRE_HOLD_MS` and stores it as neutral in `localStorage` (inside `try/catch`). If the head moves too much, ask the user to hold still.
- [ ] Slow position-only auto-recentre (`POS_RECENTRE_TC_S`) while |yaw| < 10° and the status is `tracking`.
- [ ] If render fps would trigger Light mode while head tracking is on, let the existing switch to Light mode happen. The audio effect continues on the 2D map.
- [ ] Add head sliders (smoothing, lookahead) to `TUNABLES` in `debug.js`, and a raw vs filtered yaw plot.

**Done when:** `HUMAN`: yaw stays within about ±1° while sitting still, turns have no visible overshoot, and covering the face with a hand for 1 s causes no jump.

### Phase H3: Make the sound stay in the room (1 day, core)

- [ ] `SoundSource`: keep room `az/el/dist` as they are. Add `applyPose(pose, tc)`, which computes the head-relative position and updates panner, stereo pan and distance gain. `setPosition` uses the same path with the latest pose, so there is only one piece of position code.
- [ ] `engine.setListenerPose(pose)`: stores the pose and applies it to every source. New sources from `loadTrack` start with the current pose. With a neutral pose, all outputs must equal today's values.
- [ ] `engine.playOneShot(buffer, az, el, dist, { frame: 'head' | 'room' })`, default `'head'`, so the localization test doesn't change.
- [ ] `earcons.pointAt` uses the **room** frame, because it describes where the cursor is.
- [ ] Main loop order: active input (hands or mouse) → controller → head pose, if on → `engine.setListenerPose` → visuals.
- [ ] Store: `head: { enabled, status, pose }`. Update `pose` by mutation each frame, as `cursor` does. Use `store.set` only for `enabled` and `status`.
- [ ] Turning off with `T` eases to neutral over 200 ms, so there is no click.
- [ ] Complete the side panel group **Head tracking (optional)**: On/Off, Recentre button, status dot (tracking / holding / lost), and the note "Hand gestures pause while this is on. Use the mouse." Add `T` and `Z` to the help card.
- [ ] No-camera testing: a "Simulate" option in the debug view enables the add-on without a camera. `Q` / `E` turn the simulated head at `SIM_TURN_DEG_S`, and `Z` recentres. No face model needed.
- [ ] 2D map: a marker on the azimuth axis showing where the user faces. The sounds themselves don't move.
- [ ] 3D scene: rotate the head model with the user: `head.rotation.order = 'YXZ'; head.rotation.set(pitch, -yaw, -roll)` in radians.

**Done when:** with Simulate on, holding `Q` moves a centred sound to the right ear. `HUMAN`: the camera checks in §7 pass. **This is the first version worth showing to people.**

### Phase H4: Lean in, and look to listen (1 day)

**Leaning**
- [ ] Feed `x, y, z` into the pose, multiplied by `LEAN_GAIN` and clamped to `LEAN_MAX_M`. Never let a source get closer than `MIN_DIST`.
- [ ] Add a `nearGain` node to each source's HRTF path: `clamp(1 / dist, 1, NEAR_GAIN_MAX)`. It stays at 1 while head tracking is off, so today's sound is unchanged.

**Look to listen**
- [ ] `src/mapping/attention.js` (pure): picks the source closest to the facing direction within `CONE_DEG`, keeps it until `EXIT_DEG`, and needs `DWELL_MS` to switch.
- [ ] The faced source gets `BOOST_DB` and the others `DUCK_DB`, through a separate `attentionGain` node that doesn't touch the user's volume setting. If no source is faced, everything returns to 0 dB.
- [ ] After the dwell, the faced source also becomes the **focused** source, so the tone sliders and arrow keys adjust whatever you look at. Pause this while grabbing, while adjusting, and for 3 s after a click in the side panel.
- [ ] Visuals: a soft glow builds on the source during the dwell, on both the 2D map and in 3D.
- [ ] Separate "Look to listen" toggle.

**Done when:** `HUMAN`: facing a sound brings it forward smoothly, leaning in is clearly audible, and focus never changes by surprise during a grab or adjustment. Listen for distortion with all sources close. If there is any, lower `NEAR_GAIN_MAX`.

### Phase H5: A room around you (1–1½ days)

**Sound**
- [ ] One shared stereo convolver in the engine (`makeImpulse` with the `ROOM` values), fed by a small send from each source **before** its panner, and returned to `sourcesBus` **without** a panner. It is the still, surrounding part of the scene.
- [ ] Keep the send level constant with distance while the direct sound fades. Far sounds then become more reverberant, which is a strong distance cue.
- [ ] Active only in immersive mode, with its own "Room" slider. The existing per-source Reverb setting doesn't change.

**Sight**
- [ ] New 3D camera option, **Inside**: camera at the listener's position, about 80° field of view, listener model hidden. It moves with the user's position for parallax and follows about 35% of yaw. It must not follow 100%, because the screen stays still while the head turns.
- [ ] Fade between Inside and the current Outside view. The frequency ring becomes a horizon around the user.
- [ ] Sources outside the view get a glowing edge marker on the correct side.
- [ ] With `prefers-reduced-motion`, the camera doesn't follow the head.

**Immersive mode (`I`)**
- [ ] Full screen, side panel and camera card hidden, Inside view, room ambience and Look to listen on. A small status dot and "I to exit" hint fade after 3 s. `I` or leaving full screen restores every previous setting.
- [ ] In Light mode, use the 2D map and keep the audio parts.

**Done when:** `HUMAN`: sounds feel outside the head more often than without the room, `I` restores the earlier state, and nobody reports discomfort after 5 minutes.

### Phase H6: First-run introduction (½–1 day)

About 30 seconds. Skippable with Esc, replayable from the Head tracking group, and shown the first time the switch is turned on.

| Step | Screen says | Behaviour |
|---|---|---|
| 1 | "Wired headphones on. Turn off any spatial audio or head tracking built into them." | Continue button. Also: "Video stays on this device. Hand gestures pause while head tracking is on." |
| 2 | "Look at the centre of the screen and hold still." | Loads the model, then recentres with a progress ring. |
| 3 | "Turn your head slowly to the left. The sound stays here." | Only one source plays, straight ahead. Advances past −20° yaw. |
| 4 | "Now to the right." | Advances past +20°. |
| 5 | "Lean in." | Advances past 8 cm. Skip this step if H4 isn't built. |
| 6 | "Now press T to hear the difference." | The full mix fades in. Offers "Enter immersive mode" if H5 is built. |

- [ ] If a step isn't completed in 15 s, offer "Skip". If no face is found, say what to fix: light, distance or camera angle.
- [ ] Speak each prompt when audio cues (`A`) are on.
- [ ] Restore the track, sound positions and settings afterwards. Don't show it during a study run.

**Done when:** `HUMAN`: someone who has never seen the app finishes without help and can say what head tracking does.

### Phase H7: Study support and docs (½ day)

- [ ] Force head tracking, look-to-listen and immersive mode **off** when a study run starts. This also returns the camera to hand tracking. Restore them after the run ends or is cancelled.
- [ ] Add an explicit "Head tracking in this run" checkbox, off by default. Offer it only for the slider condition and the localization tests, because camera gestures are paused while it is on. Log `head_tracking: true/false` in `extra` at the start of each run, so the CSV columns don't change.
- [ ] `STRETCH`: a head-tracked localization condition. It uses `frame: 'room'`, updates the one-shot's position while it plays, and needs a burst of about 1.5 s, because the current 0.27 s is too short to turn during. Comparing front/back confusion with and without head movement would make a strong study result.
- [ ] README: controls, introduction, troubleshooting. `TESTING.md`: §7. `TASKS.md`: tick Phase 6 A. `IMPLEMENTATION_PLAN.md`: point Phase 6 A to this file. `NOTES.md`: measured values and any sign changes.

---

## 6. Automated tests

| File | Covers |
|---|---|
| `tests/headPose.test.js` | Identity matrix is neutral; sign of each axis; uniform scale in the matrix is ignored; neutral subtraction; `worldToHead` is identity when neutral; the left-turn example in §3.3; distance is preserved by rotation; leaning reduces the distance to a front source |
| `tests/headFilter.test.js` | Steady input stays steady; prediction is capped and zero when still; hold → ease → neutral timing; smooth reacquire; a single outlier is ignored and a persistent one accepted |
| `tests/attention.test.js` | Cone, exit hysteresis, dwell, no source in cone, paused while grabbing |
| `tests/trackingMode.test.js` | Never two trackers at once; on → mouse input; off → previous input restored; choosing Camera turns head tracking off; no camera |
| Existing 59 tests | Must still pass unchanged |

Audio nodes, the camera and the model are checked by hand, not mocked.

## 7. Human checks (`HUMAN`, wired headphones, normal room light)

- [ ] One sound in front. Turn left: it moves to the right ear. Turn right: it moves to the left ear.
- [ ] Sound at +40°. Turn to face it: it is now centred.
- [ ] Press `T` with your head turned: the change is clear, and there is no click.
- [ ] Drag a sound with the mouse, hold it still and turn your head: the sound stays at the cursor.
- [ ] With the switch on, waving and pinching at the camera does nothing. Switch off: gestures work at once, and the sound is the same as before.
- [ ] Slow, medium and fast turns. Note at which speed the delay becomes noticeable.
- [ ] Move a hand across your face, look away for 5 s, then return: no jumps.
- [ ] Press `S`: Plain stereo also responds to head turns.
- [ ] Try glasses, low light, and a second person in the frame.
- [ ] fps stays above 20 with head tracking on and High visuals. Note the machine and the delegate.
- [ ] Ten minutes of use: no discomfort, and no need to recentre more than once or twice.
- [ ] Chrome and Firefox.

Show it to 3–5 people who haven't seen it. Ask "Where was the sound when you turned?" and "Would you keep using this with `T` on or off?" Their answers decide whether to tune H1–H3 further before building H4–H6.

## 8. Risks

| Risk | Plan |
|---|---|
| Face tracking alone is too slow on some laptops | Less likely with hands paused, but measure in H1. Light mode is the first fallback. A Web Worker is the second: test that the packaged module wasm loads in one, and allow 1 extra day. |
| Users think hand control is broken | Panel note, a toast when switching, and the status dot. |
| **Delay breaks the illusion** | Prediction and faster ramps. If it still fails the H3 check, tune before adding features, since H4–H6 can't hide it. |
| Matrix signs or layout differ from §3.2 | One pure function to fix, checked in H1. |
| Something briefly hides the face | Hold the pose, ignore outliers, blend back in. |
| Up/down and front/back stay weak | Expected with generic HRTFs. Head turning helps front/back most. Don't promise height. |
| Headphones with their own head tracking move the sound twice | Step 1 of the introduction and a README note. |
| Look to listen feels like the app changing the mix on its own | Small boost, slow fade, separate toggle. |

## 9. Works with the other plans

- **Recording:** the recording taps the final output, so a viewer hears the performer's head turns. Show the facing direction in the demo HUD, or the movement will be confusing. `T` on/off while turning is a strong shot for the demo.
- **Music sources:** multi-stem tracks benefit most, because there is something to turn towards in every direction.
- **Rear orbit (Phase 6 D):** a natural next step after H3, because sounds behind the user become findable by turning.

## 10. Estimate

| Phase | Time |
|---|---|
| H1 Track the head | ½–1 day |
| H2 Make it steady | ½–1 day |
| H3 Sound stays in the room | 1 day |
| **Core subtotal** | **2–3 days** |
| H4 Lean in, look to listen | 1 day |
| H5 Room and immersive mode | 1–1½ days |
| H6 Introduction | ½–1 day |
| H7 Study and docs | ½ day |
| **Total** | **5–7 days** |

If time is short after the core, build **H6 next**: it's what makes a new user notice the effect after turning the switch on. Then H4, then H5. H7's forced-off rule must ship **before any study run**, whichever phases are built.
