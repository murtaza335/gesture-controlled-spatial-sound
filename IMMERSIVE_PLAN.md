# Plan: A better 3D and immersive experience

Immersive mode works, but it isn't immersive. It shows a few flat balls in an empty, muddy space, the picture and the sound turn by different amounts, and there is nothing to do once you're inside.

This plan fixes that in order: **make eyes and ears agree → make it beautiful → make it a place → make it sound real → let the user touch it → give it a story.**

It follows [IMPLEMENTATION_PLAN.md §0](IMPLEMENTATION_PLAN.md): work phase by phase, run `npm run build` and `npm test` after each phase, keep tunable numbers in `src/config.js`, add no new npm dependencies, and record decisions in `NOTES.md`. It builds on [HEAD_TRACKING_PLAN.md](HEAD_TRACKING_PLAN.md) and replaces its §H5 decisions about the Inside camera and immersive mode.

---

## 1. What is wrong today

Seen in the running app on 2026-12-02 with the simulated head, and checked against the code. Sound quality has not been judged by ear.

### Picture

| Problem | Cause |
|---|---|
| Sounds look like **flat, blown-out discs** | Emissive light is so strong that shading disappears, and there is no tone mapping. |
| A **hard crescent** cuts through each ball | The glow is a flat sprite through the ball's centre, so the ball hides part of it. |
| Balls at the sides **stretch into eggs** | The 80° vertical field of view becomes about 120° across on a wide screen. |
| Everything is tinted **olive-brown** | Glow colour comes from a spectrum average, not from the sound's own colour. Large additive glows overlap and show banding. |
| It's an **empty void** | There is only a grid, which visibly ends. No sky, horizon, depth or scale. |
| The spectrum ring looks **broken from inside** | Its bars start in front and run one way round, so only the right half of the view is filled. They stand at the user's feet and are cut off by the screen. |
| You can't tell **which sound is which** | No labels, and every sound is the same ball. |

### Eyes and ears

| Problem | Cause |
|---|---|
| **The picture and the sound disagree** | The picture turns by 35% of the head turn, while the sound assumes the picture stays still on the screen. Turn 40° and they are 14° apart. This is the most important fault in this plan. |
| Most of the world **can't be reached** | The user can only turn about ±45° and still see the screen. |

### Sound

| Problem | Cause |
|---|---|
| The demo sounds are **hard to locate** | Bass is cut above 600 Hz and Pad above 1200 Hz. Height and front/back cues mostly live above about 4 kHz. |
| Nothing comes from **behind, above or past you** | Every stem starts in front, at a fixed spot and almost the same distance. |
| The room is **generic noise** | One white-noise tail, with no early reflections and equal decay at every pitch. Real rooms lose treble first. |
| **Bug:** pressing `S` silently removes room ambience | `setSpatialMode` disconnects every output of `sourceGain`, including the room send, and reconnects only the panner. |

### Interaction

| Problem | Cause |
|---|---|
| In immersive mode you **can't move sounds** except with arrow keys | Dragging only exists on the hidden 2D map, and hand gestures are paused. The app's main idea is missing from its showpiece mode. |
| **Bug:** low frame rate drops immersive mode to 2D | The automatic Light mode doesn't know about immersive mode. |

**Good news:** it ran at 60 fps in immersive mode at 1830×896 on this laptop's integrated Intel graphics, without camera tracking. There should be room for a richer scene, but the budget with tracking on must be measured (V0).

---

## 2. Decisions (fixed, don't re-decide)

| Topic | Decision | Reason |
|---|---|---|
| One source of truth | One pure module computes the **camera** and the **listener** from the same inputs, every frame. | Eyes and ears can't drift apart again. |
| Camera ownership | Still one tracker at a time, as already decided. | Keeps speed and the earlier choice. |
| Two ways in | Immersive mode asks for **Head** (look around with your head, move sounds with the mouse) or **Hands** (grab sounds in 3D, look around with the mouse). It remembers the last choice. | Immersive no longer forces head tracking on, and hand control returns to the best mode. |
| Head look | Amplified: the world turns by `LOOK_GAIN` × the head turn, beyond a small dead zone. | A comfortable ±40° turn reaches ±90° or more. |
| Visual assets | All procedural: geometry, shaders and generated textures. Each world is original. | No downloads or licensing, and a small bundle. |
| Post-processing | Bloom at half resolution using the passes that ship with `three`. | Real glow replaces the sprites. No new package. |
| Frame rate fallback | Immersive mode lowers its own quality (bloom, pixel ratio, particles) and never drops to 2D. | Losing the world mid-session is worse than losing detail. |
| Study | Existing tracks, their order, and the sound outside immersive mode stay unchanged. New tracks go at the end. | Study tasks load track 0, and results must stay comparable. |
| Comfort | No forced camera movement, no flashing, no roll. Reduced-motion users get no amplified look or drift. | Motion sickness ends the experience. |

---

## 3. The geometry that makes it believable

The image is on a fixed screen in front of the user. If the virtual world is rotated by `cameraYaw`, and the head is turned by `headYaw` relative to the screen, then the sound must be rendered for:

```
cameraYaw   = LOOK_GAIN × deadzone(headYaw) + manualYaw      // what is at the centre of the screen
listenerYaw = cameraYaw + headYaw                            // what the ears should hear
```

Check: turn the head 30° right with `LOOK_GAIN` = 1.5 and no dead zone. The camera faces 45° and the listener 75°. A sound at 45° is drawn at the screen centre and heard 30° to the left, which is exactly where the screen is relative to the turned head.

- **Outside view and 2D map:** `cameraYaw = 0`, so this is exactly today's head-tracking behaviour.
- **Hands:** `headYaw = 0`, so camera and listener are equal.
- Pitch works the same way with a lower gain. Roll affects only the ears. Leaning moves both by the same amount.
- **Look to listen** uses the centre of the screen (`cameraYaw`), shown by a faint reticle.
- **Remaining mismatch:** a screen fills about 30–40° of the user's view but shows more of the world, so sounds near the screen edges look closer to the centre than they sound. Use a **60° maximum vertical** field of view and cap the horizontal one at 90° to keep this and the stretching small.

Starting values: `LOOK_GAIN: 1.5`, `LOOK_GAIN_PITCH: 0.6`, `DEAD_ZONE_DEG: 3`, `FOV: 60`, `MAX_HFOV: 90`.

---

## 4. Phases

### V0: Fix the bugs and measure (½ day)

- [ ] `setSpatialMode`: disconnect only the panner or stereo node, so the room send survives. Check that `S` keeps the ambience.
- [ ] The automatic Light mode does nothing while immersive.
- [ ] Skip drawing the 2D stage, scope and side panel while they're hidden.
- [ ] Debug view: CPU time per section (tracking, audio updates, 2D, 3D), draw calls and triangles.
- [ ] Save "before" screenshots: outside, inside, and inside turned 40°.
- [ ] `HUMAN`: note fps with head tracking on, and with hand tracking on.

**Done when:** both bugs are fixed, and real budgets are written in `NOTES.md`.

### V1: Make eyes and ears agree (1 day)

- [ ] `src/mapping/viewPose.js` (pure): `resolveView({ headPose, manual, mode, reducedMotion })` → `{ camera, listener }`, using §3.
- [ ] `main.js` sends `listener` to `engine.setListenerPose` and `camera` to the 3D scene. `headTracking.js` only reports the head pose and no longer calls the engine itself, including its ease-out when switched off.
- [ ] Remove `INSIDE.FOLLOW`. Apply the field-of-view limits.
- [ ] Look around without a head tracker: drag empty space. Double-click recentres. `Z` also clears the manual yaw.
- [ ] Switching between Outside and Inside eases camera and listener together.
- [ ] Centre reticle and look-to-listen based on the camera direction.

**Done when:** tests pass. `HUMAN`: with one sound, turn until it reaches the screen centre. With eyes closed it still seems to come from the screen. Nobody feels sick after 5 minutes. Tune `LOOK_GAIN` between 1 and 2.

### V2: Make sounds beautiful (1½ days)

- [ ] Split `scene3d.js` into `src/visuals/three/`: `renderer.js`, `soundObjects.js`, `cameraRig.js`, `worlds/`. The public `createScene3d` API stays the same.
- [ ] ACES tone mapping, correct output colour space, half-resolution bloom, and subtle dithering to remove banding.
- [ ] Replace ball + sprite with a **sound object**: a small bright core, a soft rim-lit shell that ripples with that sound's level, and a particle halo. No glow sprite.
- [ ] **Colour is identity:** each sound always keeps its own hue. Loudness changes brightness and treble adds sparkle. Colour never shifts to olive.
- [ ] Four shapes so sounds can be told apart without colour: pulse (drums), low wide ring (bass), cloud (pad), shard (lead). Uploaded sounds use a default orb.
- [ ] Expanding rings on sharp hits, so the user *sees* the beat leave its source.
- [ ] Name labels that fade in near the reticle and always show for the grabbed sound.
- [ ] Remove the spectrum ring from the Inside view. Keep it in the Outside view, mirrored so it's symmetrical.
- [ ] Edge markers: a thin arc in the sound's own colour plus its name. No wide yellow wash.

**Done when:** the V0 screenshots are retaken side by side. No crescents, eggs, clipping or olive tint, and each sound can be named in a greyscale screenshot.

### V3: Make it a place (2 days)

A **world** is `{ name, build(THREE, quality), update(audioLevels, time), room }`, so picture and acoustics always change together.

| World | What you see | Room |
|---|---|---|
| **Still Lake** (first) | Night sky with stars and soft aurora, distant hills, dark water whose ripples start beneath each sound | Open and airy, long and quiet |
| **Stone Hall** | Tall columns fading into haze, with light shafts that follow the music | Large and bright, clear reflections |
| **Small Room** | Warm wooden space, close walls, soft lamp light | Short and intimate |

- [ ] Build **Still Lake** completely and get it judged before starting the others.
- [ ] Shared pieces: sky dome, depth fog matched to the horizon, floor without a visible end, drifting dust for depth when leaning.
- [ ] Each sound lights its surroundings. Use cheap shader lights, not one real-time light with shadows per sound.
- [ ] The world answers the music slowly (aurora, water, haze). No strobing.
- [ ] World picker in the panel, and a slow cross-fade when changing.

**Done when:** a still screenshot looks like somewhere you'd want to be, and leaning shows clear depth.

### V4: Make it sound real (2 days)

- [ ] **Room model** (`src/audio/room.js`): four to six early reflections from fixed wall directions, shared by all sounds, plus a decorrelated tail whose treble decays faster. Early reflections turn with the head. The tail doesn't.
- [ ] The direct-to-room balance follows distance: near is dry, far is roomy.
- [ ] Far sounds lose a little treble (a gentle low-pass by distance), in immersive mode only.
- [ ] A soft limiter after the mix, used only in immersive mode, because boosts and reflections can clip.
- [ ] **New track, "Night Garden"**, made to show off 3D: crickets and rustling around the listener, water to one side, chimes above, an owl behind, and a bee that circles. Broadband, short, sharp sounds are the easiest to locate.
- [ ] Allow stems to have a `path` (orbit, fly-by), which pauses when grabbed and resumes from where it's dropped.
- [ ] **Placement for immersive mode only:** Demo Band gets a wider layout with sounds behind the user. Leaving restores the original layout.
- [ ] Offer "Rear orbit" (IMPLEMENTATION_PLAN Phase 6 D) inside immersive mode so sounds can be *placed* behind too.
- [ ] `STRETCH`: several sets of ear measurements (HRTFs) to choose from in a 20-second "which sounds most in front?" test. Needs licensed data and a custom convolver, so decide separately.

**Done when:** an offline render confirms the correct ear is louder for sounds at ±90°, and that the mix never exceeds full scale. `HUMAN`: with eyes closed, people point to the owl behind them more often than not.

### V5: Let the user touch it (1½ days)

- [ ] Immersive entry card: **Head** or **Hands**, with one line about each and a headphone reminder.
- [ ] **Mouse in 3D:** hover highlights, drag moves a sound around the listener, wheel changes distance. Dragging empty space looks around.
- [ ] **Hands in 3D:** a glowing hand at the cursor position. The existing pinch grabs, and the sound trails light while it moves. Hand coordinates are relative to the camera, then converted to room coordinates.
- [ ] Grab feedback in the 3D scene: the object tightens, a tether appears, and distance rings show on the ground.
- [ ] Minimal HUD that appears only on movement: track name, focused sound, and the selected tone setting as an arc around the sound.
- [ ] `[` / `]`, swipe, `Space`, `L`, `Z` and `I` all work inside. Controls hide after 3 s without input.

**Done when:** a new user moves three sounds in immersive mode, in both ways, without leaving it or reading help.

### V6: Give it a story (1 day)

A 90-second guided piece called **"First Night"**, offered when entering immersive mode. Skippable at any time.

| Time | What happens |
|---|---|
| 0–10 s | Darkness. One chime ahead. Its light reveals the lake. |
| 10–25 s | A cricket on the left, then on the right. The user turns to find them, and each one lights up when faced. |
| 25–40 s | An owl calls from behind. Turning far enough reveals the moon. |
| 40–60 s | A bee circles the user once, slowly. |
| 60–80 s | The music arrives, one stem from each direction. The aurora wakes up. |
| 80–90 s | "Now move them." One sound drifts within reach, and control passes to the user. |

- [ ] A small timeline runner (pure, tested): steps with a time, a condition and a fallback, so it never gets stuck.
- [ ] A calm exit too: fade to dark over 1 s, then return to the mixer.
- [ ] Spoken prompts when audio cues (`A`) are on.

**Done when:** five people finish it. At least four turn around for the owl without being told to.

### V7: Performance, comfort and docs (1 day)

- [ ] Three quality steps, chosen from measured frame time, with a delay before stepping back up. Order of sacrifice: particles → bloom → pixel ratio.
- [ ] Dispose of geometry, materials and textures when worlds change. Memory is stable after 20 switches.
- [ ] Handle WebGL context loss: show a message, then rebuild the scene.
- [ ] Reduced motion, Light mode without WebGL (2D map plus all audio), and screen-off mode all still work.
- [ ] README, `TESTING.md`, `NOTES.md`, and a note in HEAD_TRACKING_PLAN.md about the replaced decisions.

---

## 5. Budgets

| Measure | Target on this laptop (integrated graphics) |
|---|---|
| Frame rate in immersive mode, tracking on | 60 fps goal, never below 30 |
| 3D CPU time per frame | ≤ 5 ms |
| Draw calls | ≤ 80 |
| Particles | ≤ 6,000, animated in the shader |
| HRTF panners running at once | ≤ 16 |
| Extra JavaScript, compressed, lazily loaded | ≤ 60 kB |

## 6. Automated tests

| File | Covers |
|---|---|
| `tests/viewPose.test.js` | The §3 example; outside view equals plain head tracking; hands mode has equal camera and listener; dead zone; gain limits; reduced motion; a sound at the screen centre is always heard from the screen's direction |
| `tests/room.test.js` | Reflection directions, delays and gains; near/far balance; all gains stay in range |
| `tests/paths.test.js` | Orbit and fly-by positions; pause while grabbed; resume without a jump |
| `tests/timeline.test.js` | Order, conditions, fallbacks, skip |
| In the browser | Offline render: ear levels at ±90° and peak level; repeatable screenshots using `?headsim` with a fixed pose |

The existing 108 tests must still pass.

## 7. Human checks

Wired headphones, 3–5 people who haven't seen the old version.

- [ ] Show old and new, in mixed order. At least 80% prefer the new one.
- [ ] "Where did the sounds seem to be?" The answers include *outside my head*.
- [ ] "Rate how much you felt you were somewhere else, 1–7." Goal: an average of 5 or more. Ask for the old version too.
- [ ] No nausea above "slight" after 5 minutes.
- [ ] Without prompting, do they stay longer than 3 minutes?

## 8. Risks

| Risk | Plan |
|---|---|
| Amplified look feels strange or causes nausea | Tune in V1 before building worlds. `LOOK_GAIN: 0` is a safe fallback, with mouse look for the rest. |
| Bloom and water are too heavy with tracking on | Measure in V0. Every effect has an off switch from the start. |
| Generic HRTFs still confuse front and back | Moving sounds, head turns and reflections all help. Never rely on height alone. |
| Scope grows with pretty ideas | One world finished and judged before the second. V6 uses only Still Lake. |
| Head tracking itself is laggy or reversed on real hardware | That check from `TESTING.md` is still open. **Do it before V1**, because nothing here can hide it. |

## 9. Estimate and order

| Phase | Time |
|---|---|
| V0 Bugs and measurements | ½ day |
| V1 Eyes and ears agree | 1 day |
| V2 Beautiful sounds | 1½ days |
| **First slice: show it to people here** | **3 days** |
| V3 A place (Still Lake about 1 day, the other two about ½ day each) | 2 days |
| V4 Real sound | 2 days |
| V5 Touch | 1½ days |
| V6 Story | 1 day |
| V7 Performance and docs | 1 day |
| **Total** | **~10½ days** |

**If time is short:** V0 → V1 → V2 → Still Lake only → Night Garden track → mouse in 3D. That is about 6 days and gives most of the effect. Skip the other worlds first, then the story.
