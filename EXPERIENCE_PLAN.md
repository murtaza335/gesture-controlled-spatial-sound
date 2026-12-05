# Plan: From visualiser to full experience

The app looks like a place now, but you can't yet play it. This plan makes it an instrument: sound that belongs to the room, sounds you can grab in 3D, DJ tools that follow the beat, a guided start, and a way to share what you made.

Order: **groundwork → real sound → touch → performance → places and story → your music → DJ → sharing → devices → test with people.**

It follows [IMPLEMENTATION_PLAN.md §0](IMPLEMENTATION_PLAN.md): work phase by phase, run `npm run build` and `npm test` after each phase, keep tunable numbers in `src/config.js`, add no new npm dependencies, never set `AudioParam.value` in the animation loop, and record decisions in `NOTES.md`.

It takes over the unfinished parts of [IMMERSIVE_PLAN.md](IMMERSIVE_PLAN.md) (the rest of V3, and V4–V7). Where the two differ, this one wins. Phase X5 includes J1 and J2 of [MUSIC_SOURCES_PLAN.md](MUSIC_SOURCES_PLAN.md). Jamendo search stays in that plan.

`HUMAN` = needs a person with a camera or headphones. `STRETCH` = skip if time is short.

Status marks: `[x]` built and covered by tests where testable · `[~]` partly built (see the note) · `[ ]` not built. `HUMAN` items stay open until a person has tried them. Status as of 2026-12-03: X0, X1 and X2 are built apart from the items noted below; X3 onwards is not started.

---

## 1. What the code allows today

Checked in the code on 2026-12-03. All 164 tests and the build pass. Items marked *(estimate)* were not measured.

| Finding | Effect on this plan |
|---|---|
| `CONFIG.MAP` limits azimuth to ±90°, and both grabbing and `setPosition` clamp to it. | A sound can *start* behind you, but jumps to the side when grabbed. Fix in X0, before Night Garden. |
| Grabbing uses `stage.nearest`, which measures distance on the 2D map. | 3D needs its own picker based on angles (X2). |
| `setImmersive` always needs head tracking, and stops if the camera is refused. | Hands mode and mouse-only entry need a new path (X2). |
| Each stem is an `AudioBufferSourceNode`. It can't report its position or play backwards, and **Pitch** changes its speed, so stems drift apart. | Scratching, loops and beat sync need a new player (X6). |
| Source ids are the stem's index in the track, and `loadTrack` stops everything first. | Two decks need unique ids (X6). |
| The club's speakers are about 10–15 m away, at ±23°, ±72° and ±133°. | Plain distance loss would make them almost silent. Speaker output needs its own level rule (X1). |
| There is no limiter after the mix. | Needed before adding reflections, echo and drops (X1). |
| `EffectComposer` is created without multisampling, so the canvas `antialias` setting has no effect. | Explains the jagged edges in the 3D view (X3). |
| The club makes about 100–130 draw calls on busy beats *(estimate)*. The target is 80. | Measure, then merge and instance (X3). |
| The club's floor shockwave and laser brightness still react to hits under reduced motion. Nothing limits how often they fire. | Safety fix in X0. |
| The demo tracks are built by this app: Demo Band is exactly 100 BPM and 8 bars. | Store its tempo instead of detecting it (X6). |

---

## 2. Decisions (fixed, don't re-decide)

| Topic | Decision | Reason |
|---|---|---|
| Study safety | During a study run: ±90° range, orbs output, no new room, effects, paths or decks. `_beginStudy` calls one `resetExperience()`, and a test checks it. Tracks 0–2 keep their order; new ones go after them. | Results must stay comparable. |
| Placement range | ±90° outside, full circle inside. Each track keeps **two layouts**, outside and inside. Switching view swaps them, and edits are kept in their own layout. | The 2D map can't show sounds behind you, and nobody's work is thrown away. |
| Speakers | Two outputs: **Orbs** (default, sound comes from the exact spot) and **Speakers** (club only). Speakers pans smoothly between the two nearest speakers, **not** by jumping to the closest. | Snapping would break the app's main idea, continuous movement. |
| Speaker positions | One shared list in `src/audio/speakerLayout.js`, used by both picture and sound. | They can't drift apart. |
| DJ player | One `AudioWorklet` player per deck, with all of its stems in it. It replaces buffer sources only in DJ mode. | Stems of a deck stay sample-locked, and the normal and study paths don't change. |
| Tempo matching | By speed, so pitch changes too (vinyl style), limited to ±8%. | True time-stretching is a project of its own. |
| Beat detection | Offline, once per track, in a Web Worker, assuming a constant tempo. Low confidence falls back to today's bass hits plus tap tempo. | Steadier than guessing live, and it costs nothing per frame. |
| "Stem splitting" | Called **Split into bands** in the interface: lows, mids, highs. | It separates pitch ranges, not instruments. Calling it stems would mislead people. |
| DJ gestures | Only active in **Perform mode** (`P`). Outside it, all gestures keep their current meaning. | Fist, swipe, finger counts and pinch are already taken. |
| Light safety | At most 3 large brightness changes per second, whatever the music does. Reduced motion uses slow fades only. | Photosensitivity. Three per second is the WCAG 2.3.1 limit. |
| Sharing | Replays are small JSON files with moves and settings. They never contain audio. | Small, private, and no copyright trouble. |
| Network | No server and no uploads. | The app stays static, and its privacy promise holds. |

---

## 3. Target sound path

```
                        ┌─ Orbs:     HRTF panner per sound ───────┐
stem → tone chain ──────┤                                         ├→ analyser → attention → sourcesBus
                        └─ Speakers: 6 gains → 6 speaker buses ───┘
                                     (one HRTF panner per speaker, shared by all sounds)

tone chain → room send → early reflections (turn with the head) ──┐
                       → tail (fixed around the listener) ────────┴→ sourcesBus
after the panner → echo send → echo bus ──────────────────────────→ sourcesBus

sourcesBus → limiter (always on; immersive adds 3 dB headroom before it) → master gain → master analyser → headphones + recorder
```

- The recorder taps after the master analyser, so it captures all of this without changes.
- Panners running at once: ≤ 16. Speakers mode needs only 6, however many sounds are playing.
- In Speakers mode the per-sound analyser and attention gain must sit **before** the 6 gains, because the shared speaker panners can't tell sounds apart.

---

## 4. Phases

### X0: Groundwork and safety (1½ days)

- [ ] `HUMAN` **first:** check on real hardware that head tracking turns the right way and how laggy it feels. Tune `LOOK_GAIN` between 1 and 2. X2 depends on it.
- [x] `src/mapping/placement.js` (pure): `rangeFor({ inside, study })`, `clampPosition(p, range)` and `wrapAz(az)`. The controller uses these instead of `CONFIG.MAP` directly. Crossing ±180° must not spin the sound the long way round. — *built; `tests/placement.test.js`*
- [ ] Two layouts per track (§2), swapped on the Outside/Inside switch over 400 ms. — *NOT built*
- [ ] Check that the labels in `hudText.js` say "behind" correctly, now that it can happen. — *NOT done*
- [x] `resetExperience()` and its test. — *built; `src/state/resetExperience.js`*
- [x] `src/visuals/flashLimiter.js` (pure): every world's hit effects go through it. Under reduced motion, hits become slow fades. — *built and applied to the shared hit signal in `scene3d.js`; the small per-sound rings are not routed through it*
- [x] Debug panel (`D`): CPU ms for tracking, audio updates, 2D and 3D, plus draw calls, triangles and active panners. — *built: CPU ms for audio, 2D and 3D, draw calls, triangles, panners; tracking ms was already there*
- [ ] Save "before" screenshots and fps in `NOTES.md`: club and lake, inside and outside. `HUMAN` repeats it with head and with hand tracking. — *NOT done: needs a person*

**Done when:** inside, a sound can be moved all the way round with the arrow keys. A study run behaves exactly as before. Real numbers are in `NOTES.md`.

### X1: Real sound (3½ days)

**Room acoustics**
- [x] `src/audio/room.js`. Pure part: `reflections(size, absorption)` → 6 × `{ az, el, delayMs, gain }`. Audio part: 6 delays into 6 shared HRTF panners that turn with the head, plus a tail convolver that doesn't. — *built; the room is heard when the Room amount is above 0 (immersive turns it on)*
- [x] New tail in `impulse.js`: separate decay for low, mid and high bands (treble dies first) and independent left and right noise. — *built (`renderTail`, `makeTail`)*
- [x] Each world has a `room`: Club (tight, strong low end, ~0.9 s) and Still Lake (few reflections, long and quiet, ~2.5 s). Changing world fades between two tails over 1 s. — *built for the club and the lake; crossfades over about 1 s*
- [~] Near sounds are dry, far sounds are roomier and lose a little treble. Immersive only. — *near sounds are drier and far ones roomier; the small treble loss for far sounds is NOT built*
- [x] Limiter: `DynamicsCompressorNode`, threshold −3 dB, ratio 20, fast attack. It is not a true peak limiter, so also leave 3 dB of headroom before it. — *built; on in immersive, with 3 dB headroom*

**Moving sounds**
- [x] `src/audio/paths.js` (pure): `orbit`, `flyBy`, `wander`, each `(t, params) → { az, el, dist }`. — *built; `tests/paths.test.js`*
- [x] Stems may have a `path`. Grabbing pauses it. Dropping re-centres it on the drop point, so it never jumps. — *built; grabbing pauses it, dropping re-centres it*

**Night Garden track** (`demoTracks.js`, added after Test Noise)

| Sound | Where | How it's made |
|---|---|---|
| Crickets | Front left and back right | Short 4–5 kHz pulse trains |
| Water | Right, low | Filtered noise with slow random bubbles |
| Leaves | Moving (`wander`) | Gusts of band-passed noise |
| Chimes | Above, +40° | The existing bell recipe with a sharper strike |
| Owl | Directly behind | Two soft hoots plus **breath noise** up to 8 kHz |
| Bee | Circles the head (`orbit`) | Sawtooth buzz with harmonics above 4 kHz |

The owl needs the breath noise: a pure hoot is too low-pitched to place behind you.

**Speakers that matter**
- [~] `speakerLayout.js`: the 6 speakers with azimuth, plus the pure function `speakerGains(az, layout)`: constant power, between the two nearest, all the way round. The front subs follow the front pair. — *6 speakers and constant-power gains built; the front subs following the front pair are NOT modelled*
- [x] Level rule: the sound's own distance sets loudness, and the speaker's distance doesn't. Directions come from the layout. — *built*
- [x] `O` and a toolbar switch choose Orbs or Speakers. Crossfade over 100 ms, no click. Plain Stereo mode ignores Speakers. — *built; a 100 ms dip instead of a true crossfade; plain Stereo ignores Speakers*
- [ ] In the club, each speaker's cones and rings follow **the level it is actually playing**. Rings take the colour of its loudest sound. A faint beam joins a grabbed sound to its two speakers. — *NOT built (visuals)*

**Done when:** tests pass, and an offline render shows the correct ear louder at ±90° in both outputs, with no sample above full scale. `HUMAN`: with eyes closed, people point behind them for the owl more often than not. Club and lake can be told apart by ear. Dragging a sound round the circle has no jumps or loudness holes.

### X2: Touch it in 3D (2½ days)

- [x] `src/mapping/picking.js` (pure): screen point → ray → nearest sound by angle; and ray → point on a sphere at the sound's distance. — *built; `tests/picking.test.js`*
- [x] **Mouse:** pressing on a sound grabs it, and pressing empty space looks around (as now). Wheel changes distance. The cursor shows which will happen. — *built (grab, look, wheel distance, cursor hint); not yet checked in a browser*
- [x] **Entry card** on `I`: **Head** (look with your head, move sounds with the mouse), **Hands** (grab with your hands, look with the mouse) or **Mouse only**. It remembers the choice and reminds people about headphones. If the camera fails, offer Mouse only instead of refusing. — *built; falls back to mouse only if the camera fails*
- [x] **Hands:** a glowing 3D hand at the cursor, built from the 21 landmarks as points and lines. Hand position is relative to the camera and converted to room direction with the same `view` the ears use. — *built: `src/visuals/three/hand3d.js` and `src/mapping/handPlace.js` (`tests/handPlace.test.js`); the controller now adds the view's turn to the hand cursor, so a hand grab carries with looking too; needs a real camera to check; the mouse parts of X2 were checked in a browser: clones, hover glow, no console errors*
- [x] Looking while holding a sound carries the sound with you. — *built for the mouse (re-aimed at the pointer every frame) and for the hand (the cursor is measured against the turned view)*
- [x] Feedback: hover glow, tighten on grab, light trail while moving, distance rings on the ground. — *built in `soundObjects.js` and `scene3d.js`; the trail is hidden under reduced motion; not yet looked at in a browser*
- [x] The selected tone setting shows as an arc around the focused sound. Controls hide after 3 s without input. — *built: the arc in `scene3d.js`, the timing in `src/visuals/controlsFade.js` (`tests/controlsFade.test.js`); the labels and arc fade in the inside view only; not yet looked at in a browser*
- [x] **Clone a sound in 3D mode:** make copies of a sound and place each copy (its own bubble) separately, here and there around the room. Each clone plays and moves on its own, can be grabbed and dropped like any sound, and can be removed. Cap the total number of sounds so the audio and the frame rate stay safe. — *built: `+` clones the focused sound into the emptiest spot (`src/audio/clones.js`, `tests/clones.test.js`), `Delete` removes a copy, cap of 12; not yet checked by ear in a browser*
- [ ] Check that every shortcut works inside, and that the tone gestures still work in Hands mode. — *NOT checked*

**Done when:** `picking` tests pass, and the mouse path is checked in a browser. `HUMAN`: a new user moves three sounds in both Head and Hands mode without help.

### X3: Performance and robustness (2 days)

Before more content, so every later phase has a budget to work in.

- [x] Cut draw calls: merge the static club geometry, instance the rings, beams and woofers. — *built in `djSpace.js`: speaker boxes, rims, cones, caps, horns, the 24 wave rings and the 8 lasers are instanced, and a hidden light trail is no longer drawn. The club went from about 142 draw calls to 76–80 (measured in Chrome with the debug panel, outside view, 4 sounds), the lake is about 49. Not merged: the stage furniture, the head model and the per-sound tether lines*
- [x] Give `EffectComposer` a multisampled render target (4 samples on High). — *built in `renderer.js`; changes with the detail level*
- [x] `src/visuals/qualityGovernor.js` (pure): High → Medium → Low from measured frame time. It steps down after 2 s of slow frames and up after 15 s of fast ones. Order of sacrifice: particles → multisampling → bloom → pixel ratio. It never drops to 2D in immersive mode, and a manual choice overrides it. — *built and wired (`tests/qualityGovernor.test.js`); Settings has a Detail choice (Auto/High/Medium/Low) and the debug panel shows the level; the old drop to 2D now only happens as a last resort. The "particles" it trims are the halos round each sound*
- [x] WebGL context loss: keep the audio playing, show a message, rebuild the scene when it's restored. — *built (`renderer.js`, `scene3d.js`, `main.js`); checked in Chrome with `WEBGL_lose_context`: message shown, audio untouched, picture and draw-call readout recovered*
- [x] Dispose of unused worlds after 30 s. Memory stays stable over 20 switches. — *built (`src/visuals/worldCache.js`, `tests/worldCache.test.js`); checked in Chrome: 20 switches stayed at 2 worlds (74 → 79 shapes), and after 31 s on one world the other was dropped (1 world, 34 shapes); the debug panel shows worlds, shapes and textures*

**Done when:** governor tests pass. Forcing a context loss with `WEBGL_lose_context` recovers. Draw calls are ≤ 80, or the reason they aren't is recorded. — *met: governor tests pass, context loss recovers, the club sits at 76–80 (with 12 sounds, or while many wave rings are out, it can pass 80 by a few)*

### X4: Places and story (3½ days)

- [x] **Finish Still Lake:** aurora, distant hills, and a moon behind the start position. — *built in the sky shader of `stillLake.js` (two hill ranges, aurora ahead, moon behind and above); `setReveal({moon, aurora})` lets First Night bring them in; checked in Chrome, inside view*
- [x] **Stone Hall:** columns fading into haze, light shafts that follow the music, a long bright room (~3 s). Build it only after X1's room model is approved by ear. — *built (`src/visuals/three/worlds/stoneHall.js`, room `hall` in `room.js`, about 3 s); the X1 room model has NOT been approved by ear yet, so the hall's sound needs a listen; looked at in Chrome (inside and outside); N now cycles club, lake, hall*
- [ ] `STRETCH` **Small Room:** *(not built: it is a stretch goal)* warm wood, close walls, very short room.
- [x] World picker with thumbnails in Settings. `N` cycles. Change by fading to dark and back (300 ms each way), not by drawing two worlds at once. — *built: `src/visuals/worldFade.js` (`tests/worldFade.test.js`), three cards painted with CSS gradients (no image files) in Settings > Head tracking; checked in Chrome: the screen reaches full dark, the swap happens at that moment, and the opacity ends at 0; reduced motion and Light mode cut instead*
- [x] **Presets** (`src/presets.js`, plain data): world, track, output, layout and room level. — *built (`tests/presets.test.js`); three Scene buttons in Settings > Head tracking; checked in Chrome that each scene sets track, world, output and room. "Layout" is not part of a preset: the per-world sound layouts from X0 are still not built*

| Preset | World | Track | Output |
|---|---|---|---|
| Club | DJ Space | Demo Band | Speakers |
| Forest | Still Lake | Night Garden | Orbs |
| Cathedral | Stone Hall | Rain and Bells | Orbs |

- [x] **First Night**, the 90-second guided piece from IMMERSIVE_PLAN V6. `src/story/timeline.js` (pure): steps with a time, a condition and a fallback, so it never gets stuck. `Esc` skips. It must work in Head, Hands and Mouse only. — *the runner and the script are built (`src/story/timeline.js`, `src/story/firstNight.js`, `tests/timeline.test.js`); the story is performed by `src/story/storyRunner.js` (Night Garden stems brought in on cue, the dark, moon and aurora, a caption per step); `Esc` skips it (a second `Esc` leaves immersive); changing track or place is blocked while it runs. Checked in Chrome in Mouse only mode: the crickets light up when faced, the step ends early when both are found, turning round shows the moon, the aurora wakes up. Head and Hands modes use the same view and the same conditions, but were not tried with a camera*
- [x] Every step also works by ear, with spoken prompts when audio cues (`A`) are on. — *built: each step's prompt is spoken through the audio-cues speech when `A` is on; not yet tried with a screen reader or by someone who can't see the screen*
- [x] Offer it once on first immersive entry, and from Help after that. Don't stack it on the head tracking introduction: show one or the other. — *built: a card on the first immersive entry (never while the head tracking intro is running), and a "Play First Night (90 s)" button in Settings > Head tracking; not added to the Help card itself*

**Done when:** timeline and preset tests pass. *(met: 12 timeline tests and 7 preset tests pass)* `HUMAN`: five people finish First Night, and at least four turn round for the owl unprompted.

### X5: Your own music (2½ days)

- [ ] J1 and J2 from MUSIC_SOURCES_PLAN: one shared add-a-track path, mono downmix, length and memory caps, several files as stems.
- [ ] `src/audio/bandSplit.js` (pure, run in a Web Worker): low-pass the audio forwards then backwards, so timing doesn't shift. Then:
  - lows = `LP(250 Hz)`
  - mids = `LP(2500 Hz) − LP(250 Hz)`
  - highs = `original − LP(2500 Hz)`

  The three add up to exactly the original, so an untouched split sounds the same.
- [ ] After adding a single file, offer **"Split into 3 movable bands"**, with progress and Cancel. The original is kept, so it can be undone.
- [ ] Memory: a split of a 4-minute song takes about 140 MB at 48 kHz. Count it as 3 tracks against the cap, and limit splitting to 6 minutes.
- [ ] Default layout: lows in front (their direction is hardest to hear), mids left, highs right.

**Done when:** tests show the bands sum to the input within 1e-5 and that the caps hold. `HUMAN`: a real song splits, plays in sync, and highs are easy to place.

### X6: DJ core: beat, decks, crossfader (5 days)

The riskiest phase. Build it in this order and stop after any step that isn't solid.

**A. Beat (1½ days)**
- [ ] `src/music/beat.js` (pure, in a Worker): onset strength → autocorrelation between 70 and 180 BPM → best phase → `{ bpm, firstBeatS, confidence }`. Built-in tracks store exact values. Tracks without a beat store none.
- [ ] `src/music/beatClock.js` (pure): playhead → beat, bar and phase, corrected for output latency so light matches what is *heard*.
- [ ] Low confidence: keep today's bass hits. `K` taps the tempo, and Shift+`K` halves or doubles it.
- [ ] Worlds receive `audio.beat = { phase, bar, confident }`. Lasers change on bars, floor and rings on beats, all through the flash limiter.

**B. Deck player (2 days)**
- [ ] `public/worklets/deck.js`, loaded with `import.meta.env.BASE_URL`. One output per stem, one shared playhead. Messages: load, play, rate (smoothed, may be negative), seek, loop in/out. It reports position about 60 times a second.
- [ ] Interpolate samples, and handle buffers whose sample rate differs from the context's (the demo tracks are 44.1 kHz).
- [ ] Keep the sample-reading maths in a pure module with tests. The worklet file only wraps it.
- [ ] `SoundSource` accepts an input node instead of always making a buffer source. **Pitch** is replaced by deck speed in DJ mode.

**C. Two decks (1½ days)**
- [ ] `src/audio/decks.js`: decks A and B with unique source ids (A from 0, B from 100) and 4 stems each at most. Colours and shapes tell the decks apart.
- [ ] Equal-power crossfader, beat sync (match speed within ±8%, then nudge phase), cue button.
- [ ] A floating console in front of the listener inside, because the club booth is too far away to reach: two platters, crossfader, waveforms with beat marks. A 2D version lives in the bottom bar outside immersive.
- [ ] Pinch or drag a platter to scratch. Letting go returns to normal speed over 150 ms.

**Done when:** the beat tests find 100 BPM ± 0.5 on the Demo Band drums and report low confidence on noise. Reader tests cover forward, reverse, loop edges and rate changes. `HUMAN`: two tracks stay locked for 2 minutes, scratching feels connected, and the lights land on the beat with wired headphones.

### X7: DJ effects, loop and drop (2½ days)

Perform mode (`P`). The **left hand** controls effects and the right hand still grabs sounds or platters.

| Gesture | Mouse / keys | Effect |
|---|---|---|
| Pinch, up/down | Shift + move | Filter sweep: low-pass below centre, high-pass above, open in the middle |
| Pinch, pull towards you | Shift + wheel | Echo amount, timed to the beat |
| 2 fingers, hold | `2` | Reverb throw: opens while held, then rings out |
| Fist, hold | `0` | Loop 1 bar. Holding on shortens it: 1 → ½ → ¼ |
| Fist → open hand | release `0` | **Drop** |

- [ ] `recognizer.js` gains a `perform` profile. Current gestures stay the default, and their tests must not change.
- [ ] `src/audio/fx.js`: echo and throw are sends taken **after** the panner, so they come from where the sound is.
- [ ] Echo feedback is capped at 0.7. Every effect returns to neutral when the hand is lost for more than 300 ms.
- [ ] `src/music/drop.js` (pure): loop → build-up (rising filter and noise) → half a beat of silence → release on the next bar line.
- [ ] The light show follows the same states: lights narrow in the build-up, go dark in the silence, and open wide on the drop as **one** slow-fading bloom.
- [ ] On-screen labels for each gesture the first three times it's used.
- [ ] Without a confident beat, loops use fixed lengths, and drops release immediately.

**Done when:** gesture and drop tests pass, including every way of losing the hand. `HUMAN`: ten drops in a row land on the bar, and nothing clicks, howls or triggers by accident in 2 minutes of free movement.

### X8: Record, replay, share (2 days)

Recording itself is already built ([RECORDING_PLAN.md](RECORDING_PLAN.md)).

- [ ] `src/record/moves.js` (pure): records positions, tone, effects, world, output and deck actions at 20 Hz, storing only what changed. Replays with interpolation. The file has a version number.
- [ ] **Replay** runs the moves with the hands hidden. Grabbing anything takes over from that moment.
- [ ] Save and open `.spatialset.json`. For uploaded music it stores name, length and a fingerprint, then asks for the file on opening.
- [ ] Treat opened files as untrusted: check every field and range, limit the size to 5 MB, and insert names as text only.
- [ ] **Make a clip:** pick up to 30 s of a replay and record it with the existing recorder. `STRETCH`: a vertical 9:16 layout.
- [ ] Both recording ways (tab and stage-only) must capture the immersive labels. Stage-only copies the canvas, so it has to draw them itself.

**Done when:** tests cover round trip, unknown version, bad values and interpolation across ±180°. A saved Demo Band set replays the same on another machine.

### X9: More ways in (2 days)

- [ ] **Gamepad** (`src/input/gamepad.js`): right stick looks, left stick moves the held sound, triggers grab and change distance, bumpers change track.
- [ ] **Phone as a window:** open the app on the phone, hold it up and turn around. The screen turns with you, so the camera follows the phone and `headYaw` is 0. Use the existing `manual` input of `viewPose.js` with no extra gain.
  - iOS only allows motion access after a tap, so ask from the entry card.
  - It needs HTTPS. Test on a deployed build, not on the laptop's plain `http` address.
  - Start on Low quality, with large touch targets and no hand tracking.
- [ ] `STRETCH` **Phone worn on the head, steering the laptop.** This frees the laptop camera for hands, the best setup of all. It needs a peer connection, paired without a server by QR code, and yaw drift correction. Decide separately.
- [ ] **Accessibility pass** for everything above: each world, output and DJ state is announced. First Night, Night Garden and presets work with the screen off. Every gesture has a key. Every new control has a label and visible focus.

**Done when:** gamepad mapping tests pass, and the app is usable with the keyboard alone. `HUMAN`: a phone on Android and one on iOS, plus one full session with the screen off.

### X10: Test with people, then polish (2 days, plus finding testers)

- [ ] 3–5 people, wired headphones, who haven't seen the app. Use the checks in IMMERSIVE_PLAN §7, then add:
  - Can they find and use Perform mode after First Night? Where do they get stuck?
  - Orbs or Speakers: which do they prefer, and why?
  - Would they send their clip to a friend?
- [ ] Stop the session at the first sign of nausea, and ask about light sensitivity **before** starting.
- [ ] Fix the three most common problems, then retest those.
- [ ] Update README, `TESTING.md`, `NOTES.md` and the in-app help.

**Done when:** the results and the three fixes are written in `NOTES.md`.

---

## 5. New shortcuts

`P` Perform mode · `O` Orbs or Speakers · `K` tap tempo · Shift+`K` half or double tempo

These keys are free in `keyboard.js` today. `Q`, `E` and `W` belong to the simulated head, so leave them. Add each shortcut to the help sheet in the phase that builds it.

## 6. Budgets

| Measure | Target on this laptop (integrated graphics) |
|---|---|
| Frame rate in immersive mode, tracking on | 60 fps goal, never below 30 |
| 3D CPU time per frame | ≤ 5 ms |
| Draw calls | ≤ 80 |
| HRTF panners at once | ≤ 16 (8 sounds + 6 reflections, leaving 2 for cues) |
| Audio dropouts in 5 minutes of two-deck play | 0 |
| Added audio held in memory | ≤ 500 MB |
| Extra JavaScript, compressed, lazily loaded | ≤ 100 kB for everything here |

Speakers mode adds 6 panners but stops using the per-sound ones. During the 100 ms crossfade both run, and that short overshoot is accepted.

## 7. Automated tests

| File | Covers |
|---|---|
| `tests/placement.test.js` | Ranges per mode, wrap at ±180°, study limits, layout swap |
| `tests/flashLimiter.test.js` | Never more than 3 per second, reduced motion |
| `tests/room.test.js` | Reflection directions, delays, gains in range |
| `tests/paths.test.js` | Orbit and fly-by, pause on grab, no jump on drop |
| `tests/speakerGains.test.js` | Constant power everywhere, at most two speakers, no gap at ±180° |
| `tests/picking.test.js` | Ray to sound, ray to sphere, off-centre camera |
| `tests/qualityGovernor.test.js` | Step down, delay before stepping up, no flapping |
| `tests/timeline.test.js` | Order, conditions, fallbacks, skip |
| `tests/presets.test.js` | Every preset names things that exist |
| `tests/bandSplit.test.js` | Bands sum to the input, no time shift |
| `tests/beat.test.js` | Known tempos, offset, low confidence on noise |
| `tests/deckReader.test.js` | Forward, reverse, loops, rate changes, sample rates |
| `tests/perform.test.js` | Perform gestures, hand loss, drop states; default gestures unchanged |
| `tests/moves.test.js` | Round trip, bad files, interpolation |
| `tests/resetExperience.test.js` | A study run starts from the original sound and range |

The existing 164 tests must still pass. Sound, feel and comfort can't be tested this way, which is what the `HUMAN` items are for.

## 8. Risks

| Risk | Plan |
|---|---|
| Head tracking is laggy or reversed on real hardware | The first task in X0. Mouse only and Hands still work without it. |
| Generic HRTFs confuse front and back | Moving sounds, reflections and head turns help. Never make a task depend on height alone. |
| The deck worklet glitches while tracking runs | Measure after X6 B. Fallback: crossfade two normal tracks with no scratching. |
| Scratching by hand feels delayed | Camera tracking adds delay that can't be removed. Mouse and gamepad are the precise option, and the hand version is for show. |
| Beat detection fails on live or free-tempo music | Show the confidence, offer tap tempo, fall back to bass hits. |
| Perform gestures trigger by accident | Separate mode, hold times, and a visible "Perform" badge. |
| Memory runs out with long songs | The caps in X5, and a split counts as 3 tracks. |
| Scope: this is over five weeks of work | Every phase ends in something that can be shown. See §9 for the short version. |

## 9. Estimate and order

| Phase | Days | Needs |
|---|---|---|
| X0 Groundwork and safety | 1½ | – |
| X1 Real sound | 3½ | X0 |
| X2 Touch in 3D | 2½ | X0 |
| **First milestone: an instrument you can play** | **7½** | |
| X3 Performance | 2 | X1, X2 |
| X4 Places and story | 3½ | X1, X2, X3 |
| **Second milestone: a complete experience** | **13** | |
| X5 Your own music | 2½ | X0 |
| X6 DJ core | 5 | X1, X3 (X5 for decks with your own songs) |
| X7 DJ effects and drop | 2½ | X6 |
| **Third milestone: a DJ set** | **23** | |
| X8 Record, replay, share | 2 | X2 (X7 to include DJ moves) |
| X9 More ways in | 2 | X2 |
| X10 Test with people | 2 | Everything you plan to ship |
| **Total** | **~29 working days** | |

These are estimates, not measurements. X6 is the least certain and could double.

**If time is short (about 9 days):** X0 → X1 without Speakers → X2 mouse and entry card only → First Night on Still Lake → test with 3 people. Cut in this order: phone, Small Room, Stone Hall, scratching, decks.

**Test early:** show the first milestone to two people before starting X3. What they enjoy should decide whether X4 or X6 comes next.

## 10. Open questions

Work can start without answers. The default applies until you say otherwise.

| Question | Default |
|---|---|
| After the first milestone: story first (X4) or DJ first (X5–X7)? | Story first |
| Should the club start in Speakers or Orbs? | Orbs, with the Club preset using Speakers |
| Is the app deployed anywhere with HTTPS? Phone testing needs it. | No, so the phone part of X9 waits |
| Is the user study still planned? If not, its restrictions can go. | Yes, keep it protected |
