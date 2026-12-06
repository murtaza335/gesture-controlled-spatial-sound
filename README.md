# Spatial Mixer

Grab a sound with your hand and move it around your head. Hand tracking (MediaPipe) drives binaural 3D audio (Web Audio HRTF). **Use headphones** — wired ones are best, Bluetooth adds 150–300 ms of delay.

## Run

```bash
npm install     # also copies the MediaPipe wasm into public/mediapipe/
npm run dev     # http://localhost:5173 (landing page); the studio is at /studio.html
npm test        # unit tests
npm run build   # production build
```

The hand model is committed at `public/models/hand_landmarker.task`. If it is missing, download it from
`https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`.

Camera access needs `localhost` or HTTPS.

## Where things are
- **Top bar** (always visible): track pill (previous, title, next, **+** add file), a round **Play / Pause**, two status chips that say how you hear (**3D sound** / **Stereo**) and control (**Mouse** / **Hands** / **Head**) and open Setup when clicked, **Record**, **Watch** (`F`), **Setup** (gear) and **Help**.
- **Tool rail** (left): five icon tools, one open at a time. **Sounds** (pick one, copy, add a file), **Move** (orbit), **Mix** (EQ, kills, filter, echo, saved mixes), **Room** (worlds, club style, colours, scenes, echo) and **Lights** (how strongly the room reacts, what moves with what). `Alt+1`…`5` open them; click the open tool again to fold the panel away. Each panel ends with a **Connected** note.
- **Picked-sound card** (right): the sound's colour, name and place in words, **Mute / Solo / Orbit**, and its tone sliders.
- **Deck and bottom bar**: the timeline (seek, speed, loop, hot cues) and one instruction line that changes with mouse or hands.
- **Watch mode** (`F`): the room and waves full screen. One island of controls (play, track, how strongly the room reacts, room, orbit) and Bass / Mid / High meters fade after 2 s of no input. `Esc` or `F` leaves.
- **Setup** (`,`): four cards: How you control (mouse, hands, head, calibration), How you hear, How it looks, Help and access (accessibility, recording, guides). Study tools appear with `?study` in the address. Plans: [UX_PLAN.md](UX_PLAN.md), [UI_PLAN.md](UI_PLAN.md).

## Use (MVP)

| Action | How |
|---|---|
| Grab a sound | **Right hand**: pinch thumb + index near a sound |
| Move it | Keep pinching and move your hand: left/right = direction, up/down = height, toward camera = closer |
| Release | Open your fingers |
| Change track | **Right hand** quick swipe, or `[` / `]` |
| Pick a setting | **Left hand** hold up 1–5 fingers: Bass, Treble, Pitch, Filter, Reverb |
| Change it | **Left hand** pinch and drag up / down (relative); fist (hold) resets |
| Sliders | Picked-sound card (right); synced with gestures. Whole-song tone is in the Mix tool |
| Add your own audio | `+ Add` or drag a file onto the window |
| Use music from another browser tab (Spotify web, YouTube…) | **Sounds** tool → **Listen to a tab** → choose the tab and tick **Share tab audio**. **Just visualize** keeps the tab playing as normal while the room reacts; **Hear it here** silences the tab and plays it in 3D so you can move it. Needs Chrome or Edge. The deck, pitch and Record are off while it runs. Plan: [LIVE_AUDIO_PLAN.md](LIVE_AUDIO_PLAN.md) |
| One-click connect to Spotify / YouTube | Install the companion extension once: Chrome → `chrome://extensions` → Developer mode → **Load unpacked** → pick the `extension/` folder. After that, a **Connect** card appears whenever a Spotify or YouTube tab is playing (and they are listed in **Sounds**). It always plays in 3D ("Hear it here"); if Chrome refuses the one-click pass, the normal tab picker opens instead. |
| Help | `H` or `?` |
| Pick a sound | Click it in the Sounds tool or on the stage |
| Play / pause | `Space` or the button |
| HRTF ↔ stereo | `S` |
| Camera ↔ mouse mode | `M` |
| Record a demo (start / stop) | `R` |
| Setup | `,` |
| Watch mode (full screen room) | `F` |
| Open a tool | `Alt+1`…`5` |
| Debug stats | `D` |

### Mouse mode (no camera)
Click **Start without camera**. Move the mouse over the stage (the cursor is your right hand), **hold the button** to pinch, **mouse wheel** to change depth. `Shift` + move = left pinch, `1`–`5` / `0` = left fingers / fist, `Alt` + fast move = swipe.

### More controls
| Action | How |
|---|---|
| Swap 2D map ↔ 3D view | `V` or the ⤢ button on the inset |
| Light mode (2D only, for slow laptops) | Side panel → Visuals → Light. Switches automatically if fps stays under 20 |
| Calibrate your hand range | `C` or Calibrate: hold the right hand still ~1 s at far left, far right, high, low, close, far. Saved in the browser; Reset restores defaults |
| Debug + live tuning | `D`: fps, delegate, raw vs filtered plot, sliders for smoothing / pinch / swipe |

### Accessibility and study
| Action | How |
|---|---|
| Audio cues + speech | `A` (earcons for grab / release / track / reset, spoken setting names and values) |
| Screen off (eyes-free / blindfolded) | `X` |
| Study tools | Side panel → Study tools: participant ID, condition (gesture / slider), Run tasks (T1–T5), Localization, Front/back, SUS form, Export CSV |

### Head tracking (optional)
| Action | How |
|---|---|
| Turn on / off | Side panel → Head tracking, or `T` |
| Recentre ("I'm looking at the screen") | `Z` or the Recentre button |
| Look to listen | `L`: face a sound for half a second and it comes forward while the others dip a little |
| Lean in | Move your head towards the screen and sounds get closer |
| Room ambience | Side panel → Room ambience slider: a soft echo that surrounds you and stays still |
| Inside view | Side panel → 3D camera → Inside, or Enter immersive mode |
| Immersive mode | `I`: full screen, inside view, room ambience and look to listen. Press `I` or Esc to leave; everything is put back |
| Introduction | Shown the first time you turn head tracking on. Replay from the panel |
| Try it without a camera | Open `http://localhost:5173/studio.html?headsim`, press `T`, then hold `Q` / `E` to turn a fake head and `W` to lean |

With it on, sounds **stay where they are in the room** when you turn your head: turn left and a sound in front moves to your right ear. It works in both 3D · HRTF and Stereo. The 2D map shows a **YOU** marker for where you face and the 3D head turns with you.

In immersive mode the mouse can't drag sounds (the 2D map is hidden); use the arrow keys or leave with `I`. It is an add-on: while on, the camera follows your head **only**, hand gestures pause, and you move sounds with the mouse. Turning it off brings gestures back. Choosing Camera input also turns it off. It is off every time the app starts, the face model only downloads when you first switch it on, and it is forced off during study runs. Use wired headphones, and turn off any head tracking built into your headphones. Plan: [HEAD_TRACKING_PLAN.md](HEAD_TRACKING_PLAN.md).

## Recording a demo
Press `R` (or **Record** in the panel) to save a video of the app **with its own binaural audio**. Plan: [RECORDING_PLAN.md](RECORDING_PLAN.md).

- **Headphones:** the audio is tapped inside the app, so the 3D effect survives. Viewers need headphones to hear it; the countdown card says so. Large demo labels (name, direction, height, distance, last setting changed) are added while recording so silent viewers still follow. Turn them on by hand with **Visuals → Demo labels** if you use another screen recorder.
- **Start:** the browser asks what to share; pick **This tab**. A 3-2-1 countdown plays (it becomes the title card). `Esc` cancels it. If the picker is unavailable or cancelled, press `R` again to record the stage only (no picker).
- **Format:** MP4 in Chrome, WebM in Firefox. The file downloads when you stop: `spatial-mixer-YYYYMMDD-HHMMSS.mp4`. Ending the share from the browser's own bar also saves.
- **Narration:** tick **Include my microphone**. It goes only into the file, never to your headphones.
- **Limits:** 10 minutes (warning at 9). Spoken cues aren't recorded; earcons are. Recording is off during study runs.
- **Shot list:** sweep one sound slowly left to right, pausing at each end; pull it close then push it far; park it behind and press `S` twice for the 3D / stereo comparison; then Filter, Bass, Reverb and Pitch with the left hand. Don't headline up/down or front/back; they are the weakest cues for listeners.

See [TESTING.md](TESTING.md) for the full test and study walkthrough.

## Troubleshooting
- **Can't reach the edges of the map** — run Calibrate (`C`).
- **3D view is missing** — WebGL may be unavailable; the app falls back to Light mode.
- **Camera blocked** — allow it in the address bar and press Start again.
- **No sound** — check system volume; audio starts on the Start click.
- **Left/right hands swapped** — flip `HANDEDNESS_SWAP` in `src/config.js`.
- **Head tracking: wrong direction** — the signs live in `matrixToPose` in `src/mapping/headPose.js`; fix them there only.
- **Head tracking: face lost often** — face the camera with light on your face; it holds the last pose for 2 s, then eases back to straight ahead.
- **Low fps** — press `D` to see the delegate (GPU/CPU) and tracking time.
