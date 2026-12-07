# Plan: Make the app light on the browser and the laptop

This plan cuts how much CPU, GPU, battery and download the app uses, without changing how it looks or sounds in any way a user would notice. It is ordered by **benefit for the effort**: the first phases are small, low-risk edits, and the last phase (hand tracking in a Web Worker) is a real refactor.

It follows the rules in [IMPLEMENTATION_PLAN.md §0](IMPLEMENTATION_PLAN.md):
- Work phase by phase.
- Run `npm run build` and `npm test` after each phase.
- Keep every tunable number in `src/config.js`, under a new `CONFIG.PERF` block.
- Add no new npm dependencies.
- Stop for the *Human check* at the end of each phase.
- Record decisions in `NOTES.md`.
- Commit each phase as `Perf N: <summary>`.

---

## 0. What is already done (don't redo)

- three.js, the bloom passes, the face tracker and PostHog are lazy-loaded. PostHog waits for `requestIdleCallback`.
- The quality governor ([qualityGovernor.js](src/visuals/qualityGovernor.js)) trims particles, then MSAA, then bloom, then pixel ratio when frames are slow.
- The pixel ratio is capped at `CONFIG.MAX_PIXEL_RATIO` (1.5).
- The 2D map, camera overlay and scope are not drawn in immersive mode or watch mode.
- Hand and face detection only run when the camera has a **new** video frame.
- `requestAnimationFrame` already stops in hidden tabs.

## 1. Where the cost is today

| # | Cost | Where | Why it's expensive |
|---|---|---|---|
| A | The main loop runs once per screen refresh | [main.js `loop`](src/main.js) | On 120 Hz or 144 Hz laptops, everything (3D, 2D map, scope, meters, UI) runs 2–2.4× more often than at 60 fps, with no visible gain. |
| B | Hand detection runs on the main thread | [handTracker.js](src/input/handTracker.js) `detectForVideo` | It blocks drawing for about 5–20 ms on every camera frame. With head tracking on, face detection adds the same again. |
| C | `backdrop-filter: blur()` sits over the live WebGL canvas | `.deck` in immersive mode ([dj.css:18](src/ui/dj.css#L18)), `.scene-view`/`.stage-view`, `.cam-badge`, `.imm-hud`, `.head-intro` ([layout.css](src/ui/layout.css)) | The canvas changes every frame, so the GPU re-blurs everything behind each panel every frame. On integrated GPUs this can cost more than bloom. |
| D | The renderer asks for `powerPreference: 'high-performance'` | [renderer.js:10](src/visuals/three/renderer.js#L10) | It wakes the discrete GPU on dual-GPU laptops, which means more battery drain and fan noise. |
| E | The governor always starts at `high` | [main.js:98](src/main.js#L98) | Weak machines pay for 4× MSAA plus bloom until the governor notices, a few seconds later. |
| F | Each sound's analyser is read twice per frame | `getLevel()` in [soundSource.js:288](src/audio/soundSource.js#L288) (time domain) and [soundObjects.js:223](src/visuals/three/soundObjects.js#L223) (frequency) | That's 2 × N analyser copies plus loops every frame, when 30 Hz is plenty for visuals. |
| G | UI writes on every frame | [ui.js `frame`](src/ui/ui.js) | Writing `--lvl` and toggling classes on every row each frame triggers style recalculation even when nothing changed. |
| H | The landing page waveform runs forever | [index.html](index.html) (110 bars, `tick` loop) | It keeps animating after you scroll past it. |
| I | Unused code | [wireTerrain.js](src/visuals/wireTerrain.js) | It isn't imported anywhere. |
| J | Heavy assets have no cache headers | [vercel.json](vercel.json) | `/models/*` (7.8 MB hand, 3.8 MB face) and `/mediapipe/wasm/*` (about 10 MB used) can be re-downloaded on later visits. |

---

## 2. Decisions (fixed, don't re-decide)

| Topic | Decision | Reason |
|---|---|---|
| Frame cap | `CONFIG.PERF.MAX_FPS = 60` | This app gains nothing above 60. |
| Idle frame rate | `CONFIG.PERF.IDLE_FPS = 30` when **paused**, with no input for `IDLE_AFTER_MS = 5000`, no recording, no story running and no study task | While music plays, the visuals react to the audio, so they stay at 60. |
| Recording | No frame cap below 30 while recording (`RECORD.FPS`) | Recorded video must stay smooth. |
| Blur | Remove `backdrop-filter` from panels that sit over the canvas. Make their background more opaque instead (alpha about 0.88–0.92). Keep blur on short-lived modals (`.cam-offer`, `.tour-veil`, `.toast`). | Modals are short-lived and usually cover a paused scene. |
| GPU preference | `powerPreference: 'default'` | The browser picks. The governor still protects frame rate. |
| Starting tier | `medium` when `navigator.hardwareConcurrency <= 4` or `navigator.deviceMemory <= 4`, otherwise `high` | The governor can still step up after 15 s of fast frames. |
| Analyser rate | `CONFIG.PERF.ANALYSE_HZ = 30`. Between reads, reuse the last value. | Visual-only. Audio is untouched. |
| Camera | Request `frameRate: { ideal: 30, max: 30 }` | Some webcams default to 60 fps, which doubles detection work. |
| Hands | Keep `numHands: 2` | The left hand drives the setting card, so it can't be dropped. |
| Worker | One **classic** worker hosts both the hand and face models. The main thread sends one `ImageBitmap` per new video frame, with at most one in flight. If the worker can't start, fall back to the current in-thread trackers. | MediaPipe's loader uses `importScripts`, which module workers don't have. Vite bundles classic workers as IIFE by default. |
| Cache | `/models/*` and `/mediapipe/*` get `Cache-Control: public, max-age=2592000, stale-while-revalidate=86400` | These files aren't content-hashed, so `immutable` would be unsafe when the models are upgraded. |

---

## Phase P0: Baseline (measure first)

Nothing changes in the code. Record the numbers below in `NOTES.md` under **Perf baseline**, so every later phase can be compared against them.

Take each scenario for 30 s on the user's laptop, in Chrome, on battery if possible. Use:
- The debug panel's render FPS, `cpu.audioMs`, `draw2dMs`, `draw3dMs`, `trackMs` and tier.
- Chrome's Task Manager (Shift+Esc): CPU % for the tab and the GPU process.

| Scenario | Render FPS | Tab CPU % | GPU proc % | trackMs | Tier |
|---|---|---|---|---|---|
| Landing page, top, idle | | | | – | – |
| Studio, mouse mode, 3D, demo playing | | | | – | |
| Studio, camera on, hand in view | | | | | |
| Studio, camera + head tracking | | | | | |
| Immersive mode, camera on | | | | | |
| Studio, paused, idle 10 s | | | | – | |

Also write down the screen refresh rate (60, 120 or 144 Hz). The frame cap's gain depends on it.

---

## Phase P1: Quick wins (A, C, D, H, I)

**1. Frame cap and idle rate (A).** Edit [main.js `loop`](src/main.js).
- At the top of `loop`, after `requestAnimationFrame(loop)`, compute `budget = 1000 / targetFps()`. If `now - lastDrawAt < budget - 1.5`, return. Otherwise set `lastDrawAt = now`. The 1.5 ms tolerance keeps a 60 Hz screen from dropping every other frame because of timing jitter.
- `dt` must be computed from `lastNow` **after** the skip check, so animations keep the correct speed.
- `targetFps()` returns `IDLE_FPS` when all the idle conditions in §2 hold. Otherwise it returns `MAX_FPS`. Put the condition in a pure function, `src/perf/frameBudget.js` (`targetFps({playing, lastInputAt, now, recording, storyActive, studyActive}, cfg)`), and test it in `tests/frameBudget.test.js`.
- The governor's `slowMs` and `fastMs` thresholds (26 and 19 ms) still make sense at 60 fps. Feed it the time the frame actually took to draw, not the time since the last drawn frame, so idle 30 fps isn't mistaken for slowness. Keep the old feed if it turns out to be the same thing.
- The low-FPS fallback to Light mode (`renderFps < 20`) must ignore idle periods.

**2. Remove blur over the canvas (C).** In [layout.css](src/ui/layout.css) and [dj.css](src/ui/dj.css), delete `backdrop-filter` from `.scene-view`/`.stage-view`, `.cam-badge`, `.imm-hud`, `.head-intro` and `.app.immersive .deck`. Raise the alpha of each background so text contrast stays the same. `tests/contrast.test.js` must still pass.

**3. GPU preference (D).** In [renderer.js:10](src/visuals/three/renderer.js#L10), change `'high-performance'` to `'default'`.

**4. Landing waveform (H).** In the inline script in [index.html](index.html), watch the waveform element with an `IntersectionObserver`. Only schedule `tick` while it is intersecting and `!document.hidden`, and cancel the frame request otherwise. Also stop it on `visibilitychange`.

**5. Delete [wireTerrain.js](src/visuals/wireTerrain.js) (I).** First confirm with `grep -r wireTerrain` that only the file itself refers to it.

**Acceptance:** build and tests pass. On a 120 Hz or higher screen, render FPS reads about 60 while playing and about 30 when paused and idle. Tab CPU % and GPU % are lower than in P0 for every studio scenario.

**Human check:**
- Panels in 3D and immersive mode are still readable over a bright scene.
- Dragging a sound and turning your head both feel as responsive as before.
- The landing waveform still animates on screen, and CPU drops once you scroll past it.
- On a dual-GPU laptop, the discrete GPU stays idle (check in the OS GPU monitor).

---

## Phase P2: Per-frame trimming (E, F, G)

**1. Starting tier (E).** Add `startTierFor({ cores, memory })` to [qualityGovernor.js](src/visuals/qualityGovernor.js). It returns `'medium'` when `cores <= 4 || memory <= 4` (an undefined value counts as unknown, not weak), otherwise `'high'`. In [main.js:98](src/main.js#L98), pass `start: startTierFor({ cores: navigator.hardwareConcurrency, memory: navigator.deviceMemory })`. Add cases to `tests/qualityGovernor.test.js`.

**2. Analyser reads at 30 Hz (F).**
- `SoundSource.getLevel()` keeps a cached value and only re-reads the analyser when `ctx.currentTime` has advanced `1 / ANALYSE_HZ` since the last read.
- In [soundObjects.js](src/visuals/three/soundObjects.js), throttle the frequency read the same way. Keep the last `energy` and `treble` between reads. The existing smoothing after them hides the steps.
- [mixerFeature.js](src/dj/mixerFeature.js) meters (`getFloatTimeDomainData`) and [scope.js](src/visuals/scope.js): apply the same throttle when it's cheap to do. The master scope may stay at full rate if it visibly stutters.

**3. UI writes only on change (G).** In [ui.js `frame`](src/ui/ui.js):
- Round the level to 2 decimals and only call `setProperty('--lvl')` when it differs from `row.lastLvl`.
- Track `focused` and `grabbed` per row and only toggle a class when it changes.
- Read the rest of `frame()` and apply the same "write only on change" pattern to any per-frame style or text write that isn't guarded yet. Do the same for the per-frame parts of [demoHud.js](src/ui/demoHud.js).

**Acceptance:** build and tests pass. `draw3dMs` and `audioMs` are equal to or lower than P1. In the Performance panel (5 s recording), "Recalculate style" time is clearly down.

**Human check:**
- The orbs' glow and sparkle still pulse with the beat.
- The meters still look smooth.
- On a 4-core laptop, the debug panel shows the starting tier as `medium`.

---

## Phase P3: Camera and delivery (J, camera rate, model prefetch)

**1. Camera frame rate.** In [camera.js](src/input/camera.js), add `frameRate: { ideal: CONFIG.PERF.CAMERA_FPS, max: CONFIG.PERF.CAMERA_FPS }` (30) to the video constraints. `OverconstrainedError` is already handled.

**2. Cache headers (J).** Add `headers` to [vercel.json](vercel.json) for `/models/(.*)` and `/mediapipe/(.*)` with the value from §2. Leave the existing PostHog rewrites as they are. Note in `NOTES.md`: *when upgrading `@mediapipe/tasks-vision` or a model, caches will refresh within 30 days. If that's too slow, add a version folder to the path.*

**3. Prefetch the hand model.** When the camera offer opens (`offerCamera()` in [main.js](src/main.js)), start `fetch(`${BASE}models/hand_landmarker.task`)`. This is a low-priority warm-up: `{ priority: 'low' }` where supported, with errors ignored. The HTTP cache then serves it instantly when the user clicks Yes. Also warm the WASM `.wasm` file the loader will pick. Check its name in the Network panel first; it is the SIMD build on modern browsers.

**Acceptance:** build and tests pass. A second visit shows the models and WASM as served from disk cache in the Network panel. Clicking Yes on the camera offer starts tracking visibly faster than before. The debug panel shows track FPS of 30 or less.

**Human check:**
- The camera still starts on the user's webcam.
- The hand still tracks well at 30 fps.

---

## Phase P4: Tracking in a Web Worker (B)

The biggest win in camera mode. Drawing no longer waits for detection.

**1. Worker** (`src/input/tracking.worker.js`, classic):
- Messages in:
  - `init { wasmBase, handModel, faceModel?, hand: true, face: false }`
  - `frame { bitmap, ts, hand: bool, face: bool }`
  - `setFace { on }`
  - `close`
- `wasmBase` and the model paths must be **absolute URLs** (`new URL(path, location.href).href`), because the worker's base URL differs from the page's.
- Create the landmarkers with GPU and fall back to CPU, exactly as the current trackers do. GPU inside a worker needs `OffscreenCanvas` WebGL. If GPU creation fails, CPU is the fallback.
- On `frame`, run `detectForVideo(bitmap, ts)` for each active model, call `bitmap.close()`, and post back `{ ts, hand: { landmarks, worldLandmarks, handedness }, face: { matrix } , handMs, faceMs }` as plain arrays and typed arrays. Use transferables where possible.
- Report `ready { delegate }` or `error { message }` after init.

**2. Main-thread proxy** (`src/input/workerTracker.js`). It exposes the **same interfaces** as today:
- `createHandTracker(videoEl)` returns `{ stats, getFrame(now), close() }`.
- The head add-on's `createHeadTracker(videoEl)` returns `{ stats, getSample(now), close() }`.

That way [main.js](src/main.js) and [headTracking.js](src/addons/headTracking.js) need no changes beyond the import.

Frame pump:
- Use `videoEl.requestVideoFrameCallback` where available. Otherwise check `currentTime` from the main loop.
- If no frame is in flight, run `createImageBitmap(videoEl)` and post it with `[bitmap]` as a transferable. If a frame is still in flight, **drop** this one. Never queue.
- Run `createHandFrameBuilder(CONFIG).build(result, ts)` on the main thread, on the result received. It is pure and cheap, and keeping it there keeps all of today's tests valid.
- `getFrame` returns the latest built frame. `getSample` returns `{ fresh: true, pose }` exactly once per new face result, then `{ fresh: false, pose: null }` until the next one. This matches today's contract.
- Timestamps: keep the "strictly increasing" rule (`Math.max(now, last + 1)`) in the proxy.

**3. Fallback.** If `Worker` or `createImageBitmap` is missing, or the worker posts `error` or doesn't report `ready` within `CONFIG.PERF.WORKER_READY_MS = 15000`, terminate it and use today's in-thread [handTracker.js](src/input/handTracker.js) and [headTracker.js](src/input/headTracker.js) unchanged. The debug panel shows `delegate` as e.g. `GPU (worker)` or `GPU (main)`.

**4. Head tracking shares the worker.** When the add-on turns on, send `setFace { on: true }`. The face model loads inside the same worker, and each bitmap feeds both models, which avoids a second copy of the frame.

**5. Tests.** Write a pure helper for the in-flight/drop logic and the `fresh` sample logic (`src/input/framePump.js`) and test it in `tests/framePump.test.js`. MediaPipe itself is not unit-tested; that's covered by the human check.

**Acceptance:**
- Build and tests pass.
- With the camera on, render FPS holds 60 while track FPS is about 30.
- `trackMs` no longer shows up in main-thread frame time: in the Performance panel, there are no long tasks from `detectForVideo` on the main thread.
- Forcing the fallback (e.g. `?worker=0`) behaves exactly like today.

**Human check:**
- Pinch, grab, swipe and fist still feel immediate. There may be one frame (about 33 ms) more latency, which should not be noticeable.
- Head tracking still turns the sound field smoothly and recentres correctly.
- Turning the camera off and on, and toggling head tracking repeatedly, leaves no worker running (DevTools → Sources → Threads) and the camera light goes off.
- The app works in Firefox, where it may fall back to CPU in the worker or to the main thread.

---

## 3. Expected outcome

| Scenario | Expected change vs P0 |
|---|---|
| Studio on a 120/144 Hz laptop | About 40–55 % less CPU and GPU (P1 frame cap plus blur removal) |
| Paused and idle | About half of the playing cost (30 fps idle) |
| Camera mode | Steady 60 fps rendering, with no frame drops while detecting (P4) |
| Dual-GPU laptop | Discrete GPU stays asleep (P1), so less fan noise and longer battery |
| Return visits | Models and WASM come from cache: about 15–20 MB not re-downloaded (P3) |

These are estimates. P0 and the numbers after each phase are the real measurement. Add an "after" column to the P0 table in `NOTES.md` as each phase lands.

## 4. Out of scope

- Swapping MediaPipe models for lighter ones (e.g. a lite hand model). That's possible later, but it changes tracking quality and needs its own evaluation.
- Rewriting the 2D stage or scope as WebGL.
- Changing audio graph quality (HRTF panners, convolver reverbs). Audio runs on its own thread and isn't the bottleneck.
