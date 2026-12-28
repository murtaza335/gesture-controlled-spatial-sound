# Code map: from what you see to where it lives

Find the thing on screen, open the file, then search it (`Ctrl+F`) for the text in **Search for**. There are no line numbers here because they go stale; the ids and function names rarely change.

**Jump to:** [How a click travels](#how-a-click-travels) · [Screens](#screens) · [Landing page](#landing-page) · [Studio: main screen](#studio-main-screen) · [Tool panels](#tool-panels-left) · [Tone and Setup](#tone-and-setup-right) · [Watch, immersive, story](#watch-immersive-and-first-night) · [Pop-ups](#pop-ups-and-cards) · [3D worlds](#3d-worlds) · [Styling](#styling) · [Behind the screens](#behind-the-screens) · ["I want to change…"](#i-want-to-change) · [Code with no screen](#code-with-no-screen)

## How a click travels

Most studio controls follow the same path:

1. **Markup** is in [studio.html](studio.html), as an element with an `id`. The DJ panels, Watch mode and most cards are built in JS instead.
2. **Click handler** is in [src/ui/ui.js](src/ui/ui.js): `$('btnX').addEventListener(...)` calls `actions.something()`.
3. **Action** is in [src/main.js](src/main.js), in the big `const actions = {` object. It does the work.
4. **State** is in [src/state/store.js](src/state/store.js). `store.set(...)` tells the UI to redraw.

So for almost any button: search its `id` in `ui.js`, read which action it calls, then search that action in `main.js`. Keyboard shortcuts ([src/ui/keyboard.js](src/ui/keyboard.js)) call the same actions.

The DJ controls (Deck, Move, Mix, room look, Lights) differ: each is a "feature" in [src/dj/](src/dj/) that builds its own controls and saves through `dj.set(...)`.

## Screens

| Screen | How you get there | Markup | Logic |
|---|---|---|---|
| Landing page | `/` | [index.html](index.html) | Scripts at the bottom of the same file |
| Studio | `/studio.html` | [studio.html](studio.html) | [src/main.js](src/main.js) |
| Watch mode | `F` or **Watch** | Built in [src/ui/watchMode.js](src/ui/watchMode.js) | `setWatch` in [src/main.js](src/main.js) |
| Immersive mode | `I`, or Setup → Control → Head tracking | `immHud` in [studio.html](studio.html) | `setImmersive` in [src/main.js](src/main.js) |
| First Night | Setup → More | [src/story/storyRunner.js](src/story/storyRunner.js) | [src/story/firstNight.js](src/story/firstNight.js) (the script) |
| Study tools | `/studio.html?study` → Setup → Study | `studyGroup` in [studio.html](studio.html) | [src/ui/studyPanel.js](src/ui/studyPanel.js) |
| Error screen ("Try again") | Only when starting fails | `id="start"` in [studio.html](studio.html) | `async function start` in [src/main.js](src/main.js) |

## Landing page

All of it, including the CSS (`<style>` at the top) and scripts, is in [index.html](index.html).

| What you see | Search for |
|---|---|
| Top navigation | `id="topbar"` |
| "SOUND HAS A PLACE." | `class="hero"` |
| CD, sticker and window collage | `class="collage"` |
| Pinch / Move / Release and the light ribbons | `id="waves"` |
| Lime headphones poster | `id="limezone"` |
| "Bring your own music" cards (Spotify, YouTube) | `id="connect"` |
| "Your studio, in 3D" heading | `id="studio"` |
| Curved 3D studio picture | `id="screen"` |
| "HEADPHONES ON." | `class="final dark"` |
| Rising and falling wave footer | `id="wf"` |
| "Entering the studio" transition | `id="enter"` |
| Usage stats checkbox | `id="anaOpt"` |

## Studio: main screen

### Top bar

Markup is in [studio.html](studio.html) under `id="toolbar"`. Handlers are in [src/ui/ui.js](src/ui/ui.js) unless noted.

| What you see | Element id | Action in [main.js](src/main.js) | Underlying code |
|---|---|---|---|
| Previous / next track | `btnPrev`, `btnNext` | `changeTrack` | `loadTrack` in [engine.js](src/audio/engine.js) |
| Track menu | `trackSelect` | `setTrack` | Built-in songs: [demoTracks.js](src/audio/demoTracks.js) |
| **+** add a file | `btnUpload`, `fileInput` | `upload` | `addUploadedTrack` in [engine.js](src/audio/engine.js) |
| Play / Pause | `btnPlay` | `togglePlay` | `togglePlay` in [engine.js](src/audio/engine.js) |
| Record | `btnRecord` | `toggleRecord` | [recorder.js](src/record/recorder.js), [stageCapture.js](src/record/stageCapture.js) |
| Camera button | `btnCam` (handler in [main.js](src/main.js)) | `toggleCamera` | [cameraStatus.js](src/input/cameraStatus.js), [camera.js](src/input/camera.js) |
| Watch | `btnWatch` | `toggleWatch` | [watchMode.js](src/ui/watchMode.js) |
| Help (?) | `btnHelp` | none: `showHelp` in `ui.js` | [helpData.js](src/ui/helpData.js) |
| Play Spotify / YouTube | `btnLiveCta` | `startLive`, `stopLive` | [liveCapture.js](src/audio/liveCapture.js) |

### Centre

| What you see | Markup in [studio.html](studio.html) | Code |
|---|---|---|
| 2D map (sound balls, grid, cursor) | `id="stage"` | [src/visuals/stage2d.js](src/visuals/stage2d.js) |
| 3D view | `id="scene3d"` | [src/visuals/scene3d.js](src/visuals/scene3d.js) |
| Dragging sounds or looking around in 3D | `id="scene3d"` | "Drag empty space to look around" in [src/main.js](src/main.js), [picking.js](src/mapping/picking.js) |
| Swap view | `btnSwapA`, `btnSwapB` | `swapView` in [src/main.js](src/main.js) |
| Camera preview card | `id="camCard"` | [src/input/camera.js](src/input/camera.js) |
| Hand skeleton over the camera | `id="overlay"` | [src/visuals/overlay2d.js](src/visuals/overlay2d.js) |
| Bass / Mid / High meters on the 3D view | Built in JS | `mini-legend` in [src/dj/legendFeature.js](src/dj/legendFeature.js) |

### Bottom

| What you see | Markup | Code |
|---|---|---|
| Deck frame and Show / Hide | `id="deck"` in [studio.html](studio.html) | [src/ui/deck.js](src/ui/deck.js) |
| −10 / +10, timeline, A–B loop, speed | Built in JS | [src/dj/transportFeature.js](src/dj/transportFeature.js); clock maths in [transport.js](src/audio/transport.js) |
| Waveform and spectrum | `id="wave"`, `id="spectrum"` | [src/visuals/scope.js](src/visuals/scope.js) |
| Left-hand setting card ("Bass +0.0 dB") | `id="paramCard"` | "selected-parameter card" in [src/ui/ui.js](src/ui/ui.js); when it shows: [cardGate.js](src/ui/cardGate.js) |

## Tool panels (left)

The rail buttons, opening, closing and hover are in [src/ui/toolPanels.js](src/ui/toolPanels.js) (`TOOLS`). `PAGE_TOOL` in that file decides which panel each DJ page lands in.

| Panel | Component | Where |
|---|---|---|
| **Sounds** | List of sounds | `sourceList` in [studio.html](studio.html), `renderSources` in [src/ui/ui.js](src/ui/ui.js) |
| | Copy sound | `btnCloneSound`; `cloneSource` in [src/controller/controller.js](src/controller/controller.js), [clones.js](src/audio/clones.js) |
| | Add a file | `btnAddFile` in [src/ui/ui.js](src/ui/ui.js) |
| | Listen to a tab, Stop | `btnListenTab`, `btnStopLive` in [src/ui/ui.js](src/ui/ui.js) |
| | Music tabs found | `renderMusicTabs` in [src/ui/ui.js](src/ui/ui.js), [tabBridge.js](src/audio/tabBridge.js) |
| **Move** | Everything (auto-orbit, direction, rate, spread) | [src/dj/spinFeature.js](src/dj/spinFeature.js); maths in [spin.js](src/mapping/spin.js) |
| **Mix** | Everything (EQ, kills, filter, echo, flanger, stereo, tempo, hot cues, saved mixes) | [src/dj/mixerFeature.js](src/dj/mixerFeature.js); sound in [masterFx.js](src/audio/masterFx.js) and [mixMath.js](src/audio/mixMath.js) |
| **Scene** | Outside / Inside | `camSeg` in [studio.html](studio.html), `setInside` in [src/main.js](src/main.js) |
| | World cards | `worldSeg` in [studio.html](studio.html), `setWorld` in [src/main.js](src/main.js) |
| | Room echo | `roomAmount` in [studio.html](studio.html), [src/audio/room.js](src/audio/room.js) |
| | Room style and colours | [src/dj/roomFeature.js](src/dj/roomFeature.js); data in [roomStyles.js](src/visuals/roomStyles.js) |
| | More room options (haze, floor, parts, listener) | `'roomMore'` in [src/dj/roomFeature.js](src/dj/roomFeature.js) |
| **Lights** | Brightness, neon | `'roomLights'` in [src/dj/roomFeature.js](src/dj/roomFeature.js) |
| | What is what, range splits | [src/dj/legendFeature.js](src/dj/legendFeature.js); rows in [layerInfo.js](src/visuals/layerInfo.js) |
| | Response, band response | [src/dj/visFeature.js](src/dj/visFeature.js); maths in [reactivity.js](src/visuals/reactivity.js) |

The slider, toggle, chip and fold components used in these panels are in [src/ui/dom.js](src/ui/dom.js). Saved DJ settings and their limits are in [src/state/djSettings.js](src/state/djSettings.js).

## Tone and Setup (right)

| What you see | Markup in [studio.html](studio.html) | Code |
|---|---|---|
| Tone bubble (open / close) | `toneBubble` | [src/ui/toneFlyout.js](src/ui/toneFlyout.js) |
| Tone sliders | `sliders` | `buildSliders` in [src/ui/ui.js](src/ui/ui.js); ranges in [params.js](src/audio/params.js) |
| Setup bubble, drawer and tabs | `btnSettings`, `drawer` | `showSettings`, `showSettingsTab` in [src/ui/ui.js](src/ui/ui.js) |

### Inside Setup

The markup for each tab is in [studio.html](studio.html): search `dr-sec" data-tab="control"` (or `hear`, `look`, `access`, `study`).

| Tab | Component | Element id | Code |
|---|---|---|---|
| **Control** | Mouse / Hands | `inputSeg` | `setInputMode` in [src/main.js](src/main.js) |
| | Sounds stay in the room, Recentre | `tglHead`, `btnHeadCentre` | `setHeadTracking`, `recentreHead` in [src/main.js](src/main.js); [headTracking.js](src/addons/headTracking.js) |
| | Enter immersive mode | `btnImmersive` | `toggleImmersive` in [src/main.js](src/main.js) |
| | Hand calibration | `btnCalibrate`, `btnCalibReset` | [src/gestures/calibration.js](src/gestures/calibration.js) |
| **Sound** | Headphones / Speakers | `spatialSeg` | `setSpatialMode` in [src/main.js](src/main.js) |
| | Each sound / Club speakers | `outputSeg` | `setOutput` in [src/main.js](src/main.js); [speakerLayout.js](src/audio/speakerLayout.js) |
| | Look to listen | `tglAttention` | [src/mapping/attention.js](src/mapping/attention.js) |
| **Look** | Full 3D / Light | `qualitySeg` | `setQuality` in [src/main.js](src/main.js) |
| | Detail | `detailSeg` | [src/visuals/qualityGovernor.js](src/visuals/qualityGovernor.js) |
| | Demo labels | `tglHud` | [src/ui/demoHud.js](src/ui/demoHud.js); wording in [hudText.js](src/ui/hudText.js) |
| **More** | Audio cues, Screen off | `tglA11y`, `tglScreen` | [studyPanel.js](src/ui/studyPanel.js) (clicks), [accessibility.js](src/ui/accessibility.js), [earcons.js](src/audio/earcons.js) |
| | Guides | `btnTour`, `btnHelpKeys`, `btnIntro`, `btnStory` | See [Pop-ups](#pop-ups-and-cards) |
| | Privacy | `anaOpt` | [src/analytics/analytics.js](src/analytics/analytics.js) |
| | Recording options | `recordGroup` | "recording" in [src/ui/ui.js](src/ui/ui.js) |
| **Study** | All buttons | `studyGroup` | [src/ui/studyPanel.js](src/ui/studyPanel.js) |

## Watch, immersive and First Night

| What you see | Code |
|---|---|
| Watch: control island, meters, leave button | [src/ui/watchMode.js](src/ui/watchMode.js) |
| Watch: entering and leaving | `setWatch` in [src/main.js](src/main.js) |
| Immersive: head / hands / mouse choice | [src/ui/entryCard.js](src/ui/entryCard.js); choices in [entryMode.js](src/mapping/entryMode.js) |
| Immersive: where the camera and ears point | [src/mapping/viewPose.js](src/mapping/viewPose.js) |
| First Night: invitation card | [src/ui/storyOffer.js](src/ui/storyOffer.js) |
| First Night: text and steps | [src/story/firstNight.js](src/story/firstNight.js) |
| First Night: playing the steps | [src/story/storyRunner.js](src/story/storyRunner.js), [timeline.js](src/story/timeline.js) |

## Pop-ups and cards

| What you see | Markup | Code |
|---|---|---|
| Short messages (toasts) | `toasts` in [studio.html](studio.html) | `function toast` in [src/ui/ui.js](src/ui/ui.js) |
| "Want the full experience?" (camera) | `camOffer` in [studio.html](studio.html) | `offerCamera` in [src/main.js](src/main.js) |
| Quick tour | Built in JS | [src/ui/tour.js](src/ui/tour.js) (`tourSteps` has the text) |
| Help ("How do I…?") | `id="help"` in [studio.html](studio.html) | Text in [src/ui/helpData.js](src/ui/helpData.js), `renderHelp` in [src/ui/ui.js](src/ui/ui.js) |
| Head tracking intro | Built in JS | [src/ui/headIntro.js](src/ui/headIntro.js) |
| "Spotify is playing: Connect" | `tabPrompt` in [studio.html](studio.html) | `renderMusicTabs` in [src/ui/ui.js](src/ui/ui.js) |
| Calibration card | `id="calib"` in [studio.html](studio.html) | `showCalibration` in [src/ui/ui.js](src/ui/ui.js) |
| Recording countdown and timer | `recCount`, `recInd` in [studio.html](studio.html) | `renderRecording` in [src/ui/ui.js](src/ui/ui.js) |
| "Drop an audio file" | `dropzone` in [studio.html](studio.html) | "upload / drag & drop" in [src/ui/ui.js](src/ui/ui.js) |
| Debug panel (`D`) | `id="debug"` in [studio.html](studio.html) | [src/ui/debug.js](src/ui/debug.js) |
| Study task card, listening test card, SUS form, blackout | Built in JS | [src/ui/studyPanel.js](src/ui/studyPanel.js) |

## 3D worlds

| What you see | Code |
|---|---|
| DJ Space (speakers, booth, lasers, crowd, disco ball, LED screen) | [src/visuals/three/worlds/djSpace.js](src/visuals/three/worlds/djSpace.js) |
| Still Lake (sky, moon, aurora, ripples) | [src/visuals/three/worlds/stillLake.js](src/visuals/three/worlds/stillLake.js) |
| Stone Hall (columns, light shafts) | [src/visuals/three/worlds/stoneHall.js](src/visuals/three/worlds/stoneHall.js) |
| Sound objects | [src/visuals/three/soundObjects.js](src/visuals/three/soundObjects.js); colours in [sourceColors.js](src/visuals/sourceColors.js) |
| Listener's head with headphones | [src/visuals/three/listenerAvatar.js](src/visuals/three/listenerAvatar.js) |
| Your hand in the room | [src/visuals/three/hand3d.js](src/visuals/three/hand3d.js) |
| Name labels, edge markers, frequency ring, distance rings, tone arc | [src/visuals/scene3d.js](src/visuals/scene3d.js) |
| Camera movement | [src/visuals/three/cameraRig.js](src/visuals/three/cameraRig.js) |
| Glow and rendering | [src/visuals/three/renderer.js](src/visuals/three/renderer.js) |
| Fade between worlds | [src/visuals/worldFade.js](src/visuals/worldFade.js) |

## Styling

The studio loads three stylesheets in this order. Later files override earlier ones, so **check `retro.css` first** when a change has no effect.

| File | Holds |
|---|---|
| [src/ui/layout.css](src/ui/layout.css) | Positions, sizes and base look of nearly everything |
| [src/ui/dj.css](src/ui/dj.css) | Deck and DJ panel controls |
| [src/ui/retro.css](src/ui/retro.css) | The theme: colours, fonts, corners |

Icons are in [src/ui/icons.js](src/ui/icons.js). Scaling on small screens is in [src/ui/fitScreen.js](src/ui/fitScreen.js). The landing page has its own CSS inside [index.html](index.html).

## Behind the screens

| Area | Start here | Then |
|---|---|---|
| Startup and the frame loop | `async function start` and `function loop` in [src/main.js](src/main.js) | [frameBudget.js](src/perf/frameBudget.js) (frame rate) |
| All sound | [src/audio/engine.js](src/audio/engine.js) | [soundSource.js](src/audio/soundSource.js) (one sound) |
| Hand tracking | [src/input/workerTracker.js](src/input/workerTracker.js) | [tracking.worker.js](src/input/tracking.worker.js); fallback in [handTracker.js](src/input/handTracker.js) |
| Head tracking | [src/addons/headTracking.js](src/addons/headTracking.js) | [headPose.js](src/mapping/headPose.js), [headFilter.js](src/filters/headFilter.js) |
| Gestures (pinch, swipe, fingers, fist) | [src/gestures/recognizer.js](src/gestures/recognizer.js) | [features.js](src/gestures/features.js) |
| What a gesture does | [src/controller/controller.js](src/controller/controller.js) | [handToAudio.js](src/mapping/handToAudio.js) (hand → position) |
| Mouse acting as a hand | [src/input/mouseSimulator.js](src/input/mouseSimulator.js) | |
| Smoothing | [src/filters/oneEuroFilter.js](src/filters/oneEuroFilter.js) | |
| DJ feature plumbing | [src/dj/djController.js](src/dj/djController.js) | |
| User study | [src/study/taskRunner.js](src/study/taskRunner.js) | [localizationTest.js](src/study/localizationTest.js), [sus.js](src/study/sus.js), [logger.js](src/study/logger.js) |
| Usage stats | [src/analytics/events.js](src/analytics/events.js) (event list) | [analytics.js](src/analytics/analytics.js) |
| Chrome extension | [extension/background.js](extension/background.js) | [bridge.js](extension/bridge.js) |
| Moving-sound paths, position limits | [src/audio/paths.js](src/audio/paths.js) | [placement.js](src/mapping/placement.js) |
| Head or hands using the camera | [src/mapping/trackingMode.js](src/mapping/trackingMode.js) | |
| Tests | [tests/](tests/) | Mostly named after the module, such as `spin.test.js` |

## I want to change…

| Change | Go to |
|---|---|
| A sensitivity, limit or timing | [src/config.js](src/config.js) |
| A keyboard shortcut | [src/ui/keyboard.js](src/ui/keyboard.js), and its text in [helpData.js](src/ui/helpData.js) |
| A theme colour | `:root` in [src/ui/retro.css](src/ui/retro.css), then `:root` in [layout.css](src/ui/layout.css) if it is not there |
| A Tone slider's range or default | [src/audio/params.js](src/audio/params.js) |
| Which gesture does what | `update(gests` in [src/controller/controller.js](src/controller/controller.js) |
| The built-in songs | [src/audio/demoTracks.js](src/audio/demoTracks.js) |
| A room style or palette | [src/visuals/roomStyles.js](src/visuals/roomStyles.js) |
| How a world echoes | `ROOMS` in [src/audio/room.js](src/audio/room.js) |
| Help or tour text | [src/ui/helpData.js](src/ui/helpData.js), [src/ui/tour.js](src/ui/tour.js) |

To add a **tool panel**: add it to `TOOLS` in [toolPanels.js](src/ui/toolPanels.js) and add a matching `<section class="tool" data-tool="…">` in [studio.html](studio.html).

To add a **3D world**: create a file in [worlds/](src/visuals/three/worlds/) and register it in `builders` in [scene3d.js](src/visuals/scene3d.js). Then add its card in `worldSeg`, its name in `WORLD_NAMES` and `WORLD_ORDER` in [main.js](src/main.js), its echo in `ROOMS`, and its rows in `LAYERS` ([layerInfo.js](src/visuals/layerInfo.js)). For Watch mode, add it to `WATCH_ROOMS` too.

## Code with no screen

These exist in the code, but nothing on screen currently uses them:

- **One-tap scenes:** [src/presets.js](src/presets.js) and `applyPreset` in [src/main.js](src/main.js). No button calls them.
- **The instruction line:** [src/ui/hintText.js](src/ui/hintText.js) still writes `store.state.hint`, but nothing displays it.
- **Mute / Solo:** [src/dj/mixerFeature.js](src/dj/mixerFeature.js) keeps the state (`chan`), but no buttons use it. The help text in [helpData.js](src/ui/helpData.js) still says the Mix tool has them.
- **Spectrum colour:** [src/visuals/color.js](src/visuals/color.js) is only used by its test.
