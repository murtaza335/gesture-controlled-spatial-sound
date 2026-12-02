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
- Head position (leaning) is read but not used yet: x, y, z are forced to 0.
- Study runs force it off. The plan's optional "head tracking in this run" checkbox is not built.
- **Needs a human:** axis signs (`matrixToPose`), face tracking ms and fps on real hardware, how the delay feels, tuning `CONFIG.HEAD`.
- Not built yet: H4 (lean, look to listen), H5 (room ambience, inside view, immersive mode), H6 (first-run introduction), H7 extras.
