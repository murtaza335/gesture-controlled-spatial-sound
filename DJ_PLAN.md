# Plan: DJ controls, room styles and a better listener

The app can place sounds around you and show a club that reacts to the music. But the user can't control the music itself (no timeline, no speed), can't tune how strongly the visuals react, can't tell which wave shows which part of the sound, and gets one club look. This plan adds those controls, in this order:

**music clock → transport → visual sensitivity → "what is what" legend → auto orbit → listener avatar → DJ room styles → full DJ mixer.**

It follows [IMPLEMENTATION_PLAN.md §0](IMPLEMENTATION_PLAN.md): work phase by phase, run `npm run build` and `npm test` after each phase, keep tunable numbers in `src/config.js`, add no new npm dependencies, and record decisions in `NOTES.md`. It builds on [IMMERSIVE_PLAN.md](IMMERSIVE_PLAN.md) (worlds, presets, world picker) and does not change its decisions.

---

## 1. What is there today

Checked against the code on 2026-12-04.

### Playback

| Fact | Where | Consequence |
|---|---|---|
| Every stem is a looping `AudioBufferSourceNode` started at `engine.trackStartAt`. | `engine.loadTrack`, `SoundSource` | A buffer source **can't seek**. Jumping in time means starting new sources at an offset, as `cloneSource` already does. |
| Pause is `ctx.suspend()`. | `engine.togglePlay` | Pausing also stops earcons and one-shots. `ctx.currentTime` stops too, which helps a clock. |
| The `pitch` param sets `playbackRate`. | `SoundSource.setParam` | Speed and pitch would fight over the same control. |
| `cloneSource` works out the play position as `(now − trackStartAt) × currentRate`. | `engine.cloneSource` | **Bug:** wrong after any pitch change, because the rate was not constant. A real clock fixes this. |
| Demo Band is 100 BPM, 8 bars, 19.2 s. | `demoTracks.js` | Tempo is known for demo tracks, so beat-synced effects are possible. Uploaded tracks have no tempo. |

### Visuals

| Fact | Where |
|---|---|
| One shared analysis per frame: 64 log-spaced bands from **30 Hz to 16 kHz**, then `bass` = bands 0–15 (≈30–145 Hz), `mid` = 16–44 (≈145 Hz–2.5 kHz), `high` = 45–63 (≈2.5–16 kHz), plus `hit` (a bass jump) and the raw `wave`. | `scene3d.js` `analyse()` |
| Sensitivity is fixed: bands are `byte / 255`. Hits need a jump of 0.07 above the average and bass above 0.35. Hits go through `flashLimiter`. | `scene3d.js` |
| DJ Space uses those values like this (see §5, D3). | `worlds/djSpace.js` |
| Colours are two constants, `CYAN` and `MAGENTA`, plus `GREEN`. The room is one fixed build. | `djSpace.js` |
| The listener is a grey sphere with a cone nose and two small blue boxes as ears, 0.25 m, shown only in the outside view. | `scene3d.js` lines 74–87 |

### Movement

`paths.js` already has `orbit`, `flyBy` and `wander`, and path followers handle grab and drop without jumps. Only stems that ship with a path move. There is no user control over movement.

### UI

The settings drawer has tabs: Display, Accessibility, Head tracking, Calibration, Recording, Study. Free single keys: `J K G P Q U W E Y`, plus `<` `>` and `-`.

---

## 2. Decisions (fixed, don't re-decide)

| Topic | Decision | Reason |
|---|---|---|
| One music clock | A pure `transport` module owns play position, speed, loop and seek. Everything that needs "where are we in the track" asks it. | Fixes the clone bug, and seek, speed, loops and hot cues all need it. |
| Seek | Start new sources at the new offset and cross-fade 30 ms from the old ones. | Buffer sources can't seek. A short cross-fade avoids clicks. |
| Speed | **Vinyl style:** speed also changes pitch. Range 0.5×–2×. `playbackRate = speed × 2^(pitch/12)`, set in one place. | Native and click-free. Changing speed without pitch needs a time-stretch worklet; that is a stretch goal (D8). |
| Sensitivity changes visuals only | The sensitivity slider never touches the sound. Hits still go through `flashLimiter`, whatever the setting. | Users must not be able to set up flashing that breaks the photosensitivity rule. |
| "Turn them on or off" | Two separate things with different names: **Visual layers** (show/hide a wave) in the Visuals panel, and **Kills** (silence bass/mid/high in the sound) in the Mixer. | Both are useful. Different names stop users confusing "hide" with "mute". |
| Auto orbit | A global **spin** that turns sounds around the listener at a set rate. It adds to each sound's own path; it does not replace it. A held sound stops spinning and rejoins from where it is dropped. | Reuses the follower grab/drop rule, so nothing jumps. |
| Room styles | DJ Space becomes one world with several **styles** (Neon, Realistic, Warehouse, Disco, Rooftop). A style is data plus a set of components. Colour changes apply live; a style change rebuilds through the existing world fade. | One club, many looks, without copying 450 lines per look. |
| Assets | Still all procedural, including the "Realistic" textures (brick, concrete, wood, drawn into canvases at load). | Same rule as IMMERSIVE_PLAN: no downloads, no licensing. |
| Performance | Every new component has a detail level and is dropped by the `qualityGovernor` before bloom. | Realistic rooms cost more; immersive mode must never drop to 2D. |
| Study | During a study run: transport, speed, spin, FX and kills are locked off; the defaults equal today's sound exactly. | Study results must stay comparable. |
| Saving | All DJ settings saved in `localStorage` key `gsam.dj`, with a "Reset to defaults" button. | Users tune a lot; losing it on reload is annoying. |
| Reduced motion | Spin is capped at 10°/s, lasers and disco ball spots don't move, sensitivity can't raise motion above the normal level. | Comfort rule from IMMERSIVE_PLAN. |

---

## 3. Where the controls live

```
┌─────────────────────────── main view ───────────────────────────┐
│                                                                 │
│                                                                 │
├─────────────────────────── Deck (new dock, collapsible) ────────┤
│ ▶❚❚  ⏮10s  ⏭10s   00:42 ━━━━━━●━━━━━━━━━━━━ 02:13   ⟳ Loop  A·B │
│ Speed [━━●━━] 1.00×   Spin [off|↻|↺] 20 s/lap   Sens [━━●━] 100% │
└─────────────────────────────────────────────────────────────────┘
Settings drawer, new tabs:  Visuals · Room · Motion · Mixer
```

- **Deck** (new, bottom of the main view): the controls people touch all the time. Fades with the other controls in immersive mode (`controlsFade`). Collapses to one thin timeline.
- **Visuals** tab: sensitivity, the "what is what" legend and layer toggles (D2, D3).
- **Room** tab: room style, colours, components (D5).
- **Motion** tab: auto orbit details (D4).
- **Mixer** tab: master EQ and kills, filter, effects, per-sound mute/solo/pan, saved mixes (D6).

New keys: `J`/`K` = back/forward 10 s, `<`/`>` = speed down/up, `G` = spin on/off, `P` = open Mixer, `Shift+1/2/3` = kill bass/mid/high. Help overlay lists them.

---

## 4. The music clock

```
position(now) = (offset + Σ segments of (elapsed × rate)) mod duration      // in track seconds
```

The clock stores `{ anchorCtxTime, anchorPos, rate }`. Every change of speed, pitch or seek re-anchors: `anchorPos = position(now)`, `anchorCtxTime = now`, then the new rate applies. Because pause is `ctx.suspend()`, `ctx.currentTime` stops and the clock stops with it.

- `duration` = longest stem. Stems are equal length in all demo tracks; shorter stems simply loop.
- Loop region (A–B): when `position` would pass B, the transport schedules a seek to A at the exact context time (`src.start(when, A)`), so loops are sample-accurate rather than frame-late.
- Clones ask the clock for their start offset.

---

## 5. Phases

### D0: Groundwork (½ day)

- [ ] `src/audio/transport.js` (pure): `createTransport({ duration })` → `position(now)`, `setRate(r, now)`, `seek(pos, now)`, `setLoop(a, b)`, `nextLoopEvent(now)`. Tests for re-anchoring, wrap-around, loops and pause.
- [ ] `src/state/djSettings.js` (pure): defaults, `load()`/`save()` for `gsam.dj`, `clamp`/validate every field (old or broken saves fall back to defaults). Tests.
- [ ] Store slice `dj: { speed, loop, sens, layers, spin, room, mixer }`.
- [ ] Empty Deck dock and the four new drawer tabs, using existing drawer styles.

**Done when:** tests pass, the app looks and sounds exactly as before.

### D1: Transport: timeline, seek, speed, loop (1 day)

- [ ] `engine.seek(pos)`: new `SoundSource`s for every voice (clones too) at `pos`, 30 ms cross-fade, keeping params, positions and paths.
- [ ] `engine.setSpeed(x)`: `SoundSource` computes `playbackRate` from speed **and** pitch in one function.
- [ ] Fix `cloneSource` to use `transport.position()`.
- [ ] Deck: play/pause, ±10 s, timeline scrubber with current/total time, drag to seek (seek on release; while dragging, show the time only), speed slider 0.5–2× with a "1×" reset click, loop on/off, set A and B, clear.
- [ ] Track change and presets reset the clock to 0 and keep the speed.
- [ ] Short tracks (Test Noise, uploads under 5 s): timeline still works; A–B needs at least 0.25 s.
- [ ] Locked during study runs (greyed out with a tooltip saying why).

**Done when:** tests pass. `HUMAN`: scrubbing never clicks; at 1.5× a clone added mid-track stays in time; A–B loop on the Demo Band sounds seamless.

### D2: Visual sensitivity (½ day)

- [ ] `src/visuals/reactivity.js` (pure): `shape(bands, { sens, gate, smoothing, bandTrim })`. `sens` 25%–300% is a gain before the curve; `gate` (0–20%) ignores quiet hiss; `smoothing` (fast/normal/slow) sets the fall rate. Output still 0..1. Tests.
- [ ] `scene3d.analyse()` uses it. Hit detection scales its thresholds with `sens` but always goes through `flashLimiter`.
- [ ] The 2D scope uses the same setting, so both views agree.
- [ ] Deck: one **Sensitivity** slider. Visuals tab: advanced trims per band (Bass / Mid / High, 0–200%), gate, smoothing, and **Auto** (slowly normalises to the track's loudness, so a quiet upload still moves the room).
- [ ] Reduced motion: sensitivity above 100% raises brightness only, not movement.

**Done when:** tests pass. `HUMAN`: at 25% the room barely moves on Rain and Bells; at 300% the Demo Band makes it busy but never flashes faster than the limiter allows.

### D3: "What is what" legend and layer toggles (1 day)

The Visuals tab gets a live legend for the current world. Each row: colour swatch, name, what drives it with its real range, a live meter, and a show/hide switch.

| Layer (DJ Space) | Driven by | Range |
|---|---|---|
| Woofers pumping, wave rings from speakers, floor shockwave, left light | **Bass** | ≈30–145 Hz |
| Right light, deck spin speed | **Mid** | ≈145 Hz–2.5 kHz |
| Lasers, ribbon thickness | **High** | ≈2.5–16 kHz |
| Stage ribbon and the two rings around you | **Waveform** (the sound's shape over time) | whole mix |
| Spectrum wall | **All 64 bands**, low on the left to high on the right | 30 Hz–16 kHz |
| Floor ripples under each sound | **That sound's own level** | per sound, in its colour |
| Flashes | **Beat hits** (bass jumps) | limited by the flash limiter |

- [ ] Each world exports `layers: [{ id, label, driver, setVisible(on) }]`. Still Lake and Stone Hall list theirs too, so the legend works everywhere.
- [ ] Band ranges come from the analysis constants, not typed by hand, so they stay right if the crossovers change.
- [ ] Advanced: move the two crossovers (Bass/Mid 80–300 Hz, Mid/High 1–6 kHz).
- [ ] "Solo" a layer: dims all others for 3 s, so the user can see which thing it is. Hovering a legend row outlines that layer in the scene.
- [ ] Optional on-screen mini legend (3 coloured meters: Bass, Mid, High) in the corner of the 3D view.

**Done when:** every visible moving thing in DJ Space appears in the legend, and hiding each one removes exactly that thing.

### D4: Auto orbit, sound revolving around you (1 day)

- [ ] `src/mapping/spin.js` (pure): `spinAngle(t, { rate, dir, ease })` and `applySpin(pos, angle)` (adds to azimuth, keeps elevation and distance). Tests.
- [ ] Path followers get `rotate(deg)`, so a sound with its own fly-by both flies by and turns.
- [ ] `main.js` frame loop: integrates the angle with `dt` (so changing the rate never jumps), skips the held sound, updates store and engine together. Pausing music also pauses the spin (option: "keep spinning while paused").
- [ ] Controls (Deck + Motion tab): on/off; **rate** as seconds per lap (4–120 s) or **sync to tempo** (1, 2, 4 or 8 bars per lap, demo tracks only, or with tap tempo, D6); direction ↻/↺; **who spins**: all sounds / the focused sound / chosen sounds; **spread evenly** button (places sounds at equal angles before spinning); optional **height wave** (gentle up and down, ±15°) and **distance breathe** (±0.5 m).
- [ ] Works in both Orbs and Speakers output (speaker gains already follow azimuth).
- [ ] The 2D map shows a faint arrow ring while spinning.
- [ ] Off during study runs; capped at 10°/s with reduced motion.

**Done when:** tests pass. `HUMAN`: with eyes closed, the Demo Band clearly circles the head at 20 s/lap with no zipper noise; grabbing a sound mid-spin and dropping it causes no jump.

### D5: A detailed, visible listener avatar (1 day)

- [ ] New `src/visuals/three/listenerAvatar.js`, replacing the sphere in `scene3d.js`:
  - **Head:** a shaped head (lathe profile: skull, jaw, chin) with a neck and the top of the shoulders, so front and back are obvious. Simple face: eyes and a short nose, no attempt at realism (avoids the uncanny look).
  - **Headphones:** headband arc with padding, sliders, yokes, round ear cups with cushions and a logo-free cap. The **left cup glows with the left ear's level, the right cup with the right ear's** (two analysers after a channel splitter on the master), so you see what each ear gets.
  - **Facing cue:** a soft cone of light on the floor in front of the face, turning with head tracking.
- [ ] **Visibility:** 1.6× today's size by default; a rim-light (Fresnel) outline so it reads against dark worlds; a contact shadow disc on the floor; materials that look good in all three worlds.
- [ ] Head tracking still turns it (yaw, pitch, roll); headphone cups tilt with it.
- [ ] Settings (Room tab → Listener): size (1×–2.5×), skin tone and headphone colour (or "match room theme"), show face cue, show in the inside view as a small corner picture-in-picture (off by default).
- [ ] Low detail level: fewer segments, no cushions, still clearly a head with headphones.
- [ ] 2D map: replace the plain listener dot with a top-down head-with-headphones icon pointing the facing direction.

**Done when:** `HUMAN`: at the default outside view, someone who has never seen the app can say which way the head faces and that it wears headphones.

### D6: DJ room styles and theming (3–4 days)

Split `worlds/djSpace.js` (461 lines) into:

```
src/visuals/three/worlds/dj/
  index.js        buildDjSpace(THREE, { style, theme, components, reducedMotion }), same update() and layers API
  styles.js       pure data: the styles below, each = shell + floor + palette + default components
  theme.js        pure: palette presets, custom colours → shader uniforms, contrast check
  textures.js     procedural canvas textures: brick, concrete, wood, metal, carpet
  components/     speakers.js, booth.js, lasers.js, ribbons.js, spectrumWall.js, haze.js,
                  crowd.js, discoBall.js, movingHeads.js, ledScreen.js, bar.js, strobe.js, props.js
```

**Styles** (picked in the Room tab with thumbnails; the world picker's DJ card gets a style row):

| Style | Look | Default components |
|---|---|---|
| **Neon** (today) | Dark glowing shell, cyan/magenta strips | Everything there is now |
| **Realistic club** | Brick and painted walls, concrete floor with wear, wooden bar, ceiling truss with par cans and moving heads, real-looking DJ booth (two players, a mixer with knobs, laptop, cables, monitor speakers), exit signs | Crowd, moving heads, LED screen, bar, haze; no ribbons |
| **Warehouse** | Raw concrete, steel beams, high ceiling, sodium-orange work lights | Lasers, strobe, haze, crowd |
| **Disco** | Mirror ball, light-up tiled floor, velvet walls, warm colours | Disco ball, light-up floor, crowd |
| **Rooftop** | Open air, city skyline silhouette, string lights, night sky | String lights, small booth, LED screen |

**Theme controls** (live, no rebuild):

- [ ] Palette presets (Cyber cyan/magenta, Sunset, Acid green, Ice, Mono white, Warm tungsten) and two custom colour pickers (A, B) plus an accent.
- [ ] "Colour follows music" option: hue drifts slowly with the mid band.
- [ ] Light brightness, neon brightness, haze density, wall glow.
- [ ] Floor style: tiles / grid / light-up / plain.

**Components** (toggles; the legend in D3 updates with them):

- [ ] Crowd: instanced silhouettes that bob to the beat, density slider. Kept out of the 2 m around the listener so they never block sounds.
- [ ] Disco ball with moving light spots (spots still with reduced motion).
- [ ] Moving-head lights that aim at the sound objects.
- [ ] LED screen behind the booth showing the spectrum, the waveform or a pattern.
- [ ] Strobe: **only** through the flash limiter, off by default, warning text in the toggle.
- [ ] Lasers, ribbons, spectrum wall, speaker wave rings, haze (today's, now optional).
- [ ] Booth detail: platters spin at the transport speed and stop when paused; the mixer's knobs mirror the Mixer tab.

**Rules:**

- [ ] Colour changes update uniforms and instance colours only. Style changes go through `worldCache` and the 300 ms world fade.
- [ ] Each style is checked with the debug view: draw calls and triangles recorded in `NOTES.md`; the governor drops crowd → moving heads → disco spots → haze → textures resolution, in that order.
- [ ] Presets (`presets.js`) gain an optional `djStyle`. "Club" uses Realistic.
- [ ] Sound objects keep their own identity colours whatever the theme (IMMERSIVE_PLAN rule); `contrast.test.js` is extended to check every palette against the sound colours.

**Done when:** tests pass; each style holds 60 fps on the reference laptop at High detail without tracking (`HUMAN`: and stays above 30 with hand tracking on).

### D7: Full DJ mixer (2–3 days)

New master chain, inserted between `sourcesBus` and the limiter, all neutral by default:

```
sourcesBus → isolator EQ (3 bands + kills) → DJ filter → [echo] [flanger] (send/return) → width → limiter → master
```

**Master section (Mixer tab, and the most used ones mirrored on the Deck):**

- [ ] **3-band isolator** with the same crossovers as the visuals: Low / Mid / High knobs (−∞ to +6 dB) and **Kill** buttons (`Shift+1/2/3`). Built from crossover filter pairs so a full kill is really silent.
- [ ] **DJ filter**: one knob, centre = off, left = low-pass sweep, right = high-pass sweep, with resonance.
- [ ] **Echo**: time in beats (1/8, 1/4, 1/2, 1, 2) when tempo is known, else ms; feedback; mix; "freeze".
- [ ] **Flanger/phaser**: rate, depth, mix (modulated short delay).
- [ ] **Stereo width** (0 = mono, 1 = normal, 1.5 = wide) via mid/side matrix; disabled for Speakers output.
- [ ] **Master volume** and the existing limiter switch, with a peak meter.
- [ ] **Tap tempo** button (and the known BPM for demo tracks) feeding echo time and spin sync.

**Per sound (a channel strip per sound in the Mixer tab):**

- [ ] Mute, **Solo**, volume, the existing bass/mid/treble/filter/reverb/pitch, plus echo send.
- [ ] Spin on/off for this sound (D4), distance and height sliders, colour swatch matching the sound object.

**Performance tools:**

- [ ] **Hot cues**: 4 slots per track; set with Shift+click, jump with a click (uses `engine.seek`).
- [ ] **Beat jump** ±1 / ±4 beats when tempo is known.
- [ ] **Saved mixes**: save all DJ settings under a name, load, delete (localStorage). "Reset mixer" returns to neutral.
- [ ] Recording (`record/recorder.js`) captures the effects, since they sit before the master analyser.

**Done when:** tests pass for pure parts (crossover maths, beat-to-ms, settings validation). `HUMAN`: each kill removes its band cleanly; the filter sweep has no zipper noise; with everything neutral the output matches the old sound (null test: record both, subtract, near silence).

### D8: Stretch

- [ ] **Keep pitch** when changing speed: AudioWorklet time-stretch (WSOLA). Hard; only if D1–D7 are done.
- [ ] Tempo detection for uploads (onset autocorrelation), so sync works without tap tempo.
- [ ] Gestures for the new controls: left-hand twist for the DJ filter, open palm to kill bass.
- [ ] Hand-drawn spin paths (draw a circle or figure-eight on the 2D map).
- [ ] Two decks and a crossfader (load a second track).

---

## 6. New tunable values (`src/config.js`)

```js
DJ: {
  SPEED: { MIN: 0.5, MAX: 2, STEP: 0.01 },
  SEEK_XFADE_S: 0.03,
  SKIP_S: 10,
  SENS: { MIN: 0.25, MAX: 3, DEFAULT: 1, GATE_MAX: 0.2 },
  CROSSOVER_HZ: { LOW_MID: 145, MID_HIGH: 2500 },   // today's values from the band split
  SPIN: { LAP_MIN_S: 4, LAP_MAX_S: 120, DEFAULT_LAP_S: 20, REDUCED_MAX_DEG_S: 10 },
  AVATAR: { SCALE: 1.6, SCALE_MAX: 2.5 },
  CUES_PER_TRACK: 4,
}
```

Tracks get an optional `bpm` field (Demo Band: 100).

---

## 7. Tests to add

`transport.test.js`, `djSettings.test.js`, `reactivity.test.js`, `spin.test.js`, `paths.test.js` (rotate), `djStyles.test.js` (every style has valid components and a palette that passes contrast), `isolator.test.js` (crossover gains sum to flat), `beat.test.js` (beat → ms, tap tempo), and an extension of `presets.test.js` for `djStyle`.

---

## 8. Risks

| Risk | Plan |
|---|---|
| Seeking many voices at once (up to 12 with clones) may glitch on slow machines. | Cross-fade; measure in D1. If needed, seek in one scheduled batch at `now + 50 ms`. |
| Realistic room too heavy for integrated graphics. | Detail levels per component; budgets in `NOTES.md`; Neon stays the default. |
| The master chain adds latency or changes the sound when neutral. | Bypass nodes when neutral (connect around them); null test in D7. |
| Too many controls overwhelm new users. | Deck shows only transport, speed, spin and sensitivity. Everything else lives in the drawer under "Advanced". |
| Strobe and high sensitivity could flash. | Both go through `flashLimiter`; strobe off by default with a warning. |

## 9. Order and effort

| Phase | Effort | Depends on |
|---|---|---|
| D0 Groundwork | ½ day | — |
| D1 Transport | 1 day | D0 |
| D2 Sensitivity | ½ day | D0 |
| D3 Legend and layer toggles | 1 day | D2 |
| D4 Auto orbit | 1 day | D0 (tempo sync needs D7 tap tempo, else lap seconds only) |
| D5 Listener avatar | 1 day | — |
| D6 Room styles | 3–4 days | D3 (layers API) |
| D7 DJ mixer | 2–3 days | D1 |
| D8 Stretch | — | all |

About 10–12 days in total. D2, D4 and D5 are independent and give the quickest visible wins.
