# Usage & Expectations (MVP test guide)

How to run the app, what each control does, and what you **should** see/hear. If something differs, note the step number and report it (see [Reporting](#reporting-problems)).

## 0. Before you start
- Chrome or Edge on a laptop, **wired headphones** (Bluetooth adds 150–300 ms delay and will feel laggy).
- Good, even lighting; sit ~60–80 cm from the webcam; show both hands, palms facing the camera.
- Run: `npm install && npm run dev`, open <http://localhost:5173>.
- Press `D` at any time for the debug panel (fps, GPU/CPU delegate, latency, pinch ratio, finger count).

## 1. Mouse mode (no camera) — do this first
Click **Start without camera**.

| # | Do | Expect |
|---|---|---|
| 1.1 | Wait for loading | Brief "Preparing sounds…" bar, then the start screen fades and the app scales in. Music starts (4 layers: drums, bass, pad, arpeggio). |
| 1.2 | Look at the stage | 4 glowing orbs (Drums orange centre, Bass pink left, Pad purple right, Lead cyan far left/up). They pulse with their music and emit ripples. A blue cursor ring follows your mouse. |
| 1.3 | Hover near Drums | Cursor sits inside the orb's range: orb gets a pulsing white halo; hint reads **"Pinch to grab Drums"** (in blue). |
| 1.4 | Press and hold the mouse button on an orb | Cursor ring tightens into a filled dot with a ripple; orb gets a white ring; its panel card glows with "grabbed"; hint: **"Moving Drums — release to drop"**. |
| 1.5 | Drag left/right | Orb follows smoothly (eases onto the cursor, no jump). Panel readout shows az (−90…+90°). **In headphones the sound moves left/right, no clicks.** |
| 1.6 | Drag up/down | Elevation changes (−30…+45°). Sound shifts in height (subtle with generic HRTF). |
| 1.7 | Scroll wheel while dragging | Orb shrinks/grows and distance changes (0.5–5 m): nearer = bigger orb and louder. |
| 1.8 | Release the button | Small ripple; orb stays where dropped. |
| 1.9 | Press down far from any orb | Toast: "Move closer to a sound to grab it". Nothing moves. |
| 1.10 | Click a card in the side panel | Card highlights; that orb gets a rotating dashed ring (focus). |
| 1.11 | `Space` | Music pauses, button morphs to ▶, toast "Paused". Again to resume. |
| 1.12 | `S` | Pill switches 3D·HRTF ↔ Stereo with a pop, toast shown. **Audibly different**: stereo is flat left-right; HRTF sounds more "outside/around" the head. |
| 1.13 | Track dropdown, `D`, `M` | Dropdown lists Demo Band; `D` toggles stats; `M` tries camera (toast says none available if you started without it). |
| 1.14 | Console (F12) | No red errors. |

## 2. Camera mode
Reload, click **Start with camera**, allow access.

| # | Do | Expect |
|---|---|---|
| 2.1 | Allow camera | "Starting camera… / Loading hand tracking…" then the app opens in **Camera** mode. If blocked: warning toast and Mouse mode. |
| 2.2 | Look at the top-right camera card | Your image **mirrored** (like a mirror). Moving your right hand to the right moves the drawn hand to the right. |
| 2.3 | Show both hands | **Right hand = blue skeleton, left = orange.** If swapped → set `HANDEDNESS_SWAP: false` in `src/config.js` and report. The green dot in the card lights up while a hand is detected. |
| 2.4 | Hold up 0–5 fingers on the left hand | Orange number next to the wrist matches your finger count. (Counting only; no action yet.) |
| 2.5 | Check fps pill / `D` | Tracking ≥ **25 fps** (green). Delegate shows GPU or CPU; note which. |
| 2.6 | Move right hand around (no pinch) | Blue cursor follows smoothly, slight smoothing but not laggy. Nothing is grabbed. |
| 2.7 | Move cursor near Drums, then pinch thumb + index | Same grab feedback as 1.4 (ring tightens, white ring, hint "Moving Drums"). Pinch contact point shows a white line + dot on the camera card. |
| 2.8 | Move hand while pinching | Drums follow; **sound moves in headphones**; delay should feel < ~0.1 s. |
| 2.9 | Move hand toward / away from camera | Distance changes (orb size + loudness). This is noisy by design; it is smoothed heavily. |
| 2.10 | Open fingers | Released. |
| 2.11 | Hold a half-pinch (fingers not quite touching) | Should not flicker grab on/off (hysteresis). |
| 2.12 | Drop right hand out of view mid-grab | Grab ends after ~0.3 s; source stays put. |
| 2.13 | Move both hands without pinching for ~30 s | No accidental grabs or parameter changes. |

## 3. Phase 3 — two-hand gestures, tone, tracks, sliders

### Mouse mode equivalents
`Shift` + move = left pinch (left hand follows the mouse's vertical position) · `1`–`5` / `0` = left fingers / fist (`Esc` hides the left hand) · `Alt` + fast horizontal move = swipe. (Swipe is off without `Alt` so mouse flicks don't change track.)

| # | Do | Expect |
|---|---|---|
| 3.1 | Hold up 1–5 left fingers (or press `1`–`5` in mouse mode) and hold ~0.4 s | The gesture chip "Pick setting" fills a bar, then flashes green; the top-left setting card switches to **Bass / Treble / Pitch / Filter / Reverb** with a pop and a toast. Slider row highlights. |
| 3.2 | Left pinch (thumb + index), move hand up / down | "Pinch & drag" chip lights orange; value changes relative to where it started (up = more); hint reads "Adjusting …". The matching slider moves too. |
| 3.3 | Bass up on a sound | Audibly more low end. Treble up = brighter. Filter at minimum = muffled. Reverb at maximum = big room. Pitch ±12 = changes speed *and* pitch (accepted limitation). |
| 3.4 | Make a left fist and hold ~0.8 s | Chip fills, then the selected setting resets to default; toast "… reset". |
| 3.5 | Right-hand fast swipe left/right (open hand) | **One** track change per swipe (0.8 s cooldown); toast "♪ track name"; sounds list rebuilds. |
| 3.6 | `[` / `]` | Previous / next track (wraps): Demo Band → Rain and Bells → Test Noise. Old sounds fade out, new fade in. |
| 3.7 | Drag a slider (position or tone) | Orb moves / sound changes immediately; double-click a tone slider resets it. After a gesture change, the slider follows. |
| 3.8 | "Tone: All sounds" | Gestures/sliders now change every sound, not just the focused one. |
| 3.9 | `+ Add` or drag an MP3/WAV onto the window | Drop zone appears while dragging; file becomes a new track with one sound that you can grab and move. A bad file shows "This file could not be decoded…". |
| 3.10 | Watch the strip above the HUD | Waveform on the left, 64 spectrum bars on the right (warm = bass, cool = treble) moving with the music. |
| 3.11 | `H` / `?` | Help sheet opens (Esc / click outside closes). `↑`/`↓` adjust the selected setting, `←`/`→` move the focused sound 10°. |
| 3.12 | Move both hands around without pinching | **No** setting changes by accident. |

### Things to watch (real hands)
- A tight left fist may read as a pinch (thumb tip near index) and start an "adjust" instead of a reset. If that happens, tell me.
- The finger count may flicker between 4 and 5 (thumb). Hold the pose; report if it never settles.

## 4. Phase 4 — 3D, colour, calibration, debug

| # | Do | Expect |
|---|---|---|
| 4.1 | Look at the small 3D card (bottom-left) | Listener head with a nose pointing away from you, a ring of bars dancing with the music, and glowing orbs. **Orb left/right/near/far matches what you hear.** |
| 4.2 | Press `V` (or ⤢) | The views morph: 3D becomes large, the 2D map shrinks to an inset (mouse mode still works on it). `V` again swaps back. |
| 4.3 | Compare orb glow colours | Bass-heavy stems (Bass, Drums) glow warm orange; bright stems (Lead, Pad highs) glow cooler/bluer; glow brightens with loudness. |
| 4.4 | Visuals → Light | 3D disappears, 2D only. If fps stays < 20 for ~4 s with High on, it switches itself with a warning toast. |
| 4.5 | `C` (camera mode recommended) | Card with a filling ring asks 6 poses: far left, far right, high, low, close, far. Hold still ~1 s each; dots turn green; "Calibration saved ✓". |
| 4.6 | After calibrating | You can reach the full left/right and up/down range of the map without stretching. Reload: it stays. **Reset** restores defaults. |
| 4.7 | Calibrate with nearly identical poses | Warning toast explaining why; previous range kept. |
| 4.8 | `D` | Stats + a raw (red) vs filtered (green) graph of right-hand x + sliders. Raising "Smooth cutoff" makes motion snappier but shakier; lower is smoother but laggier. "Copy values" copies them to put in `src/config.js`. |

## 5. Phase 5 — accessibility and study tools

### Accessibility (`A` audio cues & speech, `X` screen off)
| # | Do | Expect |
|---|---|---|
| 5.1 | Press `A` | Toggle lights up; a voice says "Accessibility mode on". |
| 5.2 | Hover near a sound | Short blip + the sound's name spoken. |
| 5.3 | Grab / release | Rising two-note blip on grab, falling on release; a low "miss" buzz if you pinch away from any sound. |
| 5.4 | Left hand 1–5 fingers | Setting name spoken ("Bass"…). |
| 5.5 | Left pinch + drag | Soft ticks each 10% of range; on release it speaks e.g. "Bass plus 6 dB". |
| 5.6 | Fist reset / track change | Low thud / triple blip + track name spoken. |
| 5.7 | `X` | Screen goes black ("Press X to restore"); `A` mode is switched on if it wasn't. **With eyes closed you can still grab a sound and change Bass.** |

### Study session (side panel → Study tools)
1. Enter a **Participant ID**, choose **Gesture** or **Slider** condition (slider = gestures off).
2. **Run tasks**: five tasks T1–T5, each starting from a fresh Demo Band. A card shows the instruction, a timer, and a bar that fills while the answer stays within tolerance for 1 s. `Enter` = give up, `Esc` = stop. At the end: a results table, then the SUS questionnaire (10 items → score 0–100).
3. **Localization**: 21 beeps (7 azimuths × 3, shuffled). Point with the right hand and pinch (mouse: click). Run once in HRTF, press `S`, run again in Stereo to compare. **Front / back**: 12 beeps, answer `F` or `B`.
4. **Export CSV** → `gsam_<id>_<condition>_<yyyymmdd-hhmm>.csv`. Columns: `timestamp_ms, participant, condition, task_id, event, source_id, param, value, az, el, dist, extra` (`extra` is JSON). Events: `task_start/task_end` (value 1 = success; extra has time_ms, grabs, adjusts), `grab/release/grab_miss`, `adjust_start/adjust_end`, `param`, `select`, `swipe`, `reset`, `track_change`, `loc_response` (az = response, value = abs error, extra.target), `loc_fb`, `sus` (value = score).

| # | Do | Expect |
|---|---|---|
| 5.8 | Run tasks, finish T1 (e.g. drag Drums to ~60° right and hold) | Bar fills, task advances; summary table at the end. |
| 5.9 | Slider condition, try a pinch grab | Nothing happens (gestures off); sliders still work. |
| 5.10 | Localization, 21 trials | Progress bar fills; summary shows mean error per mode. **HRTF should beat stereo only slightly for left/right; front/back is expected to be weak.** |
| 5.11 | Export CSV, open in a spreadsheet | Header + one row per event with the columns above. |
| 5.12 | SUS: answer all 10 | Submit enables only when all are answered; score logged (all-best answers = 100). |

## 6. Still not built
Stretch features (head tracking, pitch-only shifting, "find the sound" game, rear orbit mode). Real user-study runs, analysis and report are for you.

## 7. Known rough edges / things to judge
- Elevation and front/back cues are weak with generic HRTF — expected. **Left/right must be clear.**
- Hand-distance depth is noisy; if it jumps, tell me how.
- Feel of pinch thresholds (`PINCH_ON` 0.25 / `PINCH_OFF` 0.38) and the hand-to-stage range (`MAP` in `src/config.js`): if you can't reach the edges, or pinches miss/stick, report it.

## Reporting problems
Send me: step number, what you saw/heard vs. expected, browser, GPU/CPU delegate and fps from `D`, and any red console errors. Also tell me which of these felt good or bad: pinch reliability, smoothness, latency, animations.

## Pass checklist
- [ ] 1.1–1.14 mouse mode all as expected
- [ ] Camera mirrored, hand colours correct, ≥ 25 fps
- [ ] Pinch grabs reliably, release is clean
- [ ] Four stems audibly from different directions
- [ ] Moving a sound has no clicks, and delay feels under ~0.1 s
- [ ] `S` makes an audible difference
- [ ] No accidental grabs


## Head tracking (optional add-on) — needs a camera and wired headphones
Automated: `npm test` covers the pose maths, the filter and the camera-ownership rules. Without a camera, open `/studio.html?headsim`, start without camera, press `T`, hold `Q` / `E`.

- [ ] Switch on with `T`. The camera card shows you. Status turns **Tracking** after a moment (Centring… first).
- [ ] Turn your head left: a sound in front moves to the **right** ear. Right: to the left ear. If it is the other way round, fix the sign in `matrixToPose`.
- [ ] Sound at +40°: turn to face it, and it is centred. Look up: the 3D head looks up. Tilt towards the right shoulder: it rolls the same way.
- [ ] `T` with your head turned: clear change, no click.
- [ ] While on, waving and pinching at the camera does nothing. Off: gestures work at once and the sound is as before.
- [ ] Press `S`: Plain stereo also follows your head.
- [ ] Cover your face with a hand for 1 s: no jump. Look away for 5 s and return: it blends back in.
- [ ] Slow, medium, fast turns: note the speed where the delay is noticeable.
- [ ] `D` shows the face tracking ms and the delegate. Note fps with it on and off.
- [ ] Choose Camera input while on: head tracking turns off.
- [ ] Start a study run while on: head tracking turns off.

### Lean, look to listen, room, inside view, immersive mode, introduction
Without a camera use `/studio.html?headsim` (`Q` / `E` turn, `W` leans).

- [ ] **Lean:** move towards the screen; a sound at 1.5 m gets closer and a little louder. Lean back: it recedes. No distortion with all sounds close (if there is, lower `NEAR_GAIN_MAX`).
- [ ] **Look to listen (`L`):** face a sound for half a second: a ring fills, the sound comes forward by about 3 dB and the others dip. Look away clearly (25°) and it relaxes. Drag a sound, or click the side panel, and focus does not change by surprise for a few seconds.
- [ ] **Room ambience:** at 60% the sounds feel less "in the head". The room does not move when you turn. At 0% the sound is exactly as before.
- [ ] **Inside view:** you are in the middle of the ring. Turning moves the picture by about a third of your turn. Sounds out of sight glow at the matching edge.
- [ ] **Immersive (`I`):** the panel disappears, full screen, status dot shows face tracking. `I` or Esc puts back view, room, look to listen, and turns head tracking off if immersive mode had turned it on.
- [ ] **Introduction:** appears once; each step moves on only when you really turn / lean; Skip works; Replay works; afterwards your sounds are where they were.
- [ ] Nobody reports discomfort after 5 minutes of immersive use. Show it to 3–5 people who haven't seen it and ask where the sound was when they turned.

### Demo recording (`R`)
Wired headphones. Automatic tests cover the pure helpers (`tests/recorder.test.js`, `tests/hudText.test.js`); everything else is by hand.

- [ ] `R` → pick "This tab" → 3-2-1 with "Best with headphones" → recording (red `● mm:ss`) → `R` → the file downloads.
- [ ] Record a source swept slowly left ↔ right. Play the file on headphones: the direction matches the video.
- [ ] Swap the headphones (left cup on right ear): the direction flips. This proves the channels weren't mixed.
- [ ] Press `S` while recording: the 3D vs plain-stereo difference is audible in the file, and the banner shows.
- [ ] Sync: with audio cues on (`A`), grab a source. The earcon lines up with the visual ripple (about one frame).
- [ ] Mic on: your voice is in the file, centred, with no echo of the music. Nothing of the mic is heard live in the headphones.
- [ ] Demo labels: grabbing and sweeping a source updates the direction line smoothly; a left-hand filter drag shows the setting bar for about 2 s. Labels don't cover the hand's working area in both the 2D-map and 3D-swapped layouts.
- [ ] `Esc` during the countdown cancels and nothing downloads.
- [ ] Stop sharing from the browser's own bar: the file still saves.
- [ ] Cancel the picker: a message offers the stage-only mode; `R` again records without a picker, with labels, camera corner and spectrum strip in the video.
- [ ] Recording is disabled while a study task, the localization test or the SUS form is open.
- [ ] fps in the `D` view stays above 20 while recording in camera mode. If not, note the machine in `NOTES.md` and suggest Light mode.
- [ ] 10-minute cap: a warning at 9 minutes, auto-stop and save at 10 (set `CONFIG.RECORD.MAX_MINUTES` to 1 to try quickly).
- [ ] A 30 s clip uploaded to YouTube (unlisted) keeps stereo (check with the headphone swap).
- [ ] Firefox: WebM records and plays.

### Interface (UI_PLAN.md)
Automatic: `tests/contrast.test.js` (text ≥ 4.5:1, control edges and focus ring ≥ 3:1, no font under 12 px) and `tests/hintText.test.js`. The rest is by hand.

- [ ] Give the app to someone who has never seen it, say only "make the drums come from the left". Note how long it takes and where they look first. Target: under 30 s without help.
- [ ] Ask them to find: pause, switch to stereo, add their own file, make the bass louder, turn on head tracking. Each should take one or two clicks (head tracking: Settings → Head tracking).
- [ ] Tab through the whole page with the keyboard: every control gets a clearly visible focus outline, and the order is toolbar → sounds → tone sliders. `,` opens Settings, `Esc` closes it and returns focus to the Settings button.
- [ ] Mouse mode never mentions "pinch" or "hand" in the bottom line; Hands mode never says "drag".
- [ ] Check at 1280×720 and at 1024 wide: the toolbar wraps without hiding anything, and the Sounds + Tone panel fits without scrolling at 1280×720.
- [ ] Browser zoom 200%: still usable. Windows high-contrast or a bright room: buttons are still easy to spot.
- [ ] The welcome tip appears once (clear `gsam.tipSeen` in local storage to see it again).
- [ ] Study mode and recording still work with the controls in their new places (Study tools: Settings → Study; recording options: Settings → Recording).

### Connected interface (UX_PLAN.md)
Automatic: `tests/links.test.js` (plain-words helpers, orbit button, club-speaker rules), `tests/watchMode.test.js` (auto-hide timing), `tests/tour.test.js` and the extended `tests/contrast.test.js`. The rest is by hand.

- [ ] **Top bar:** the two chips read "3D sound" and "Mouse" at start. Pressing `S` and `M` changes them. Clicking a chip opens Setup on the matching card.
- [ ] **Tools:** each of Sounds, Move, Mix, Room, Lights opens with its controls (`Alt+1`…`5` too). Clicking the open tool folds the panel. Every control from the old Motion, Mixer, Room and Visuals tabs is still reachable.
- [ ] **Picked-sound card:** picking a sound in the list, on the map and in the 3D view all update it. Mute, Solo and Orbit work and agree with the Mix tool's channel strips and the Move tool.
- [ ] **Watch mode:** `F` fills the screen with the 3D room (fullscreen may be refused by the browser; it still hides everything). The island fades after about 2 s without moving the mouse and the pointer hides; moving or any key brings it back. `Esc` and `F` leave and restore the previous view. The Bass / Mid / High meters move with the music. A recording shows a red dot even when the island is hidden.
- [ ] **Watch mode limits:** not available in Light picture mode (a message says so) and during a study run. During a front/back trial `F` answers "front" instead.
- [ ] **Setup:** four cards, each showing its current setting. Choosing Speakers or the club speakers changes the chip and the card text. Asking for "The club speakers" while in Stereo or the Lake switches to 3D sound and the DJ Space by itself. Study tools are hidden until `?study` is in the address.
- [ ] **Connections:** silence Bass in Mix and the bass rows in Lights grey out ("silenced in Mix"). An orbiting sound shows a purple orbit mark in the Sounds list.
- [ ] **Tour:** shows once after Start (clear `gsam.tour` to see it again), three tips, `Esc` or Skip ends it. "Replay the quick tour" is in Setup → Help and access. It never shows during a study run.
- [ ] **Narrow window (< 1100 px):** the tool panel floats over the stage instead of squeezing it.
- [ ] A person who has never seen the app can start, play, pick a sound, move it and find Watch mode without opening Setup or Help.



## Listen to a tab (LIVE_AUDIO_PLAN.md, phases 2 and 3)
Needs Chrome or Edge and a second tab playing music (Spotify web, YouTube). Automated: `npm test` covers the capture helper and the status chip wording; the sound itself can only be checked by listening.
1. Sounds tool → **Listen to a tab** → the three-step card opens; press it again and it closes. In Firefox or Safari the whole section is missing.
2. **Choose tab**, pick the music tab, tick **Share tab audio** → a "Live sound" track, a red **LIVE** badge, the chip says **Live · visualizing**, the room reacts, the studio makes **no** sound, and the music tab keeps playing as normal.
3. **Hear it here** → a toast asks you to choose the tab again (the tab can only be silenced reliably when it is picked). Pick it and tick **Share tab audio**: the music tab goes quiet, the studio plays it in 3D, and you can grab and move the sound. There must be **one** copy of the song, not an echo. Cancelling the picker returns to the first track.
4. While live: the deck is greyed with "Not available for live sound"; the Tempo and cues group and the Pitch slider are greyed; **Record** is disabled with its tooltip; pressing `R` shows "Recording is off while you listen to a tab".
5. **Stop** (or Chrome's **Stop sharing**, or closing the music tab) → toast, back to the first track, deck and Record work again, Chrome's sharing indicator is gone.
6. Choose a normal track while live (`]`) → sharing ends the same way.
7. Cancel the picker → nothing changes and no error. Share without ticking audio → the message about **Share tab audio**.
8. Pause the music in its tab → the room calms. Resume → it returns.
9. **If you hear an echo:** press `D` and read the three `live` lines. `tab silenced NO` (or a warning toast after picking) = Chrome kept the tab playing, so two copies play. `room`, `reverb` or `mixer echo` above 0 = an effect is on (Room tool, Immersive mode or a scene turn the room on; the mixer Echo is saved between visits). `2 live sound(s)` = a bug. The same check is printed in the console as `[live] echo check`. Also try: pause the song in its tab; if the echo stops but the studio still plays, the tab was not silenced.
