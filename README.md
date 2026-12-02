# Spatial Mixer

Grab a sound with your hand and move it around your head. Hand tracking (MediaPipe) drives binaural 3D audio (Web Audio HRTF). **Use headphones** — wired ones are best, Bluetooth adds 150–300 ms of delay.

## Run

```bash
npm install     # also copies the MediaPipe wasm into public/mediapipe/
npm run dev     # http://localhost:5173
npm test        # unit tests
npm run build   # production build
```

The hand model is committed at `public/models/hand_landmarker.task`. If it is missing, download it from
`https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`.

Camera access needs `localhost` or HTTPS.

## Use (MVP)

| Action | How |
|---|---|
| Grab a sound | **Right hand**: pinch thumb + index near a sound |
| Move it | Keep pinching and move your hand: left/right = direction, up/down = height, toward camera = closer |
| Release | Open your fingers |
| Change track | **Right hand** quick swipe, or `[` / `]` |
| Pick a setting | **Left hand** hold up 1–5 fingers: Bass, Treble, Pitch, Filter, Reverb |
| Change it | **Left hand** pinch and drag up / down (relative); fist (hold) resets |
| Sliders | Side panel; synced with gestures. Tone applies to the focused sound or all |
| Add your own audio | `+ Add` or drag a file onto the window |
| Help | `H` or `?` |
| Focus a sound | Click it in the side panel |
| Play / pause | `Space` or the button |
| HRTF ↔ stereo | `S` |
| Camera ↔ mouse mode | `M` |
| Record a demo (start / stop) | `R` |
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
| Try it without a camera | Open `http://localhost:5173/?headsim`, press `T`, then hold `Q` / `E` to turn a fake head and `W` to lean |

With it on, sounds **stay where they are in the room** when you turn your head: turn left and a sound in front moves to your right ear. It works in both 3D · HRTF and Stereo. The 2D map shows a **YOU** marker for where you face and the 3D head turns with you.

In immersive mode the mouse can't drag sounds (the 2D map is hidden); use the arrow keys or leave with `I`. It is an add-on: while on, the camera follows your head **only**, hand gestures pause, and you move sounds with the mouse. Turning it off brings gestures back. Choosing Camera input also turns it off. It is off every time the app starts, the face model only downloads when you first switch it on, and it is forced off during study runs. Use wired headphones, and turn off any head tracking built into your headphones. Plan: [HEAD_TRACKING_PLAN.md](HEAD_TRACKING_PLAN.md).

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
