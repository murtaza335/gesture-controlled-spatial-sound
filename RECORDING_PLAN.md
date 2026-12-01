# Plan: Built-in demo recording

This plan adds a **Record** button that saves a video of the app with its **own binaural audio**, plus an on-screen **demo HUD** (large labels for where the sound is and what's changing). The goal is a demo video where:

- viewers **with headphones** hear the source move around their head, exactly as the user heard it, and
- viewers **without headphones** (phone speakers, muted autoplay) still understand what is happening from the visuals and labels.

It follows the rules in [IMPLEMENTATION_PLAN.md §0](IMPLEMENTATION_PLAN.md): work phase by phase, run `npm run build` and `npm test` after each phase, keep tunable numbers in `src/config.js`, add no new npm dependencies, and record decisions in `NOTES.md`. It is independent of [MUSIC_SOURCES_PLAN.md](MUSIC_SOURCES_PLAN.md), so either can be built first.

---

## 0. Why build it in

The app's output is already a 2-channel binaural signal (HRTF). Any recording that keeps those two channels intact keeps the 3D effect. External screen recorders *can* do this, but it's easy to get wrong: recording through a microphone, capturing the wrong device, a mono downmix, or low bitrate all flatten the effect without warning. Tapping the app's audio **inside Web Audio** removes every one of those failure points.

---

## 1. How it works

```
                   ┌──────────────────────────── to headphones (unchanged)
sources → masterGain → master analyser → ctx.destination
                   └──→ MediaStreamAudioDestinationNode ──┐
     (optional) mic → micGain ────────────────────────────┤ (recording only, never to speakers)
                                                          ▼
 tab video (getDisplayMedia, current tab) ──────────→ MediaRecorder → .mp4 / .webm download
```

- **Audio:** a `MediaStreamAudioDestinationNode` (stereo) is connected after the master analyser, in parallel with the speakers. It receives exactly what the user hears: every source, earcons, one-shots. What the user hears doesn't change.
- **Video:** `navigator.mediaDevices.getDisplayMedia({ video: { cursor: 'always' }, audio: false, preferCurrentTab: true, selfBrowserSurface: 'include' })`. This captures the **whole tab**: stage, 3D view, camera preview with hand skeleton, scope, side-panel sliders and the HUD. The sliders matter, because they're the clearest visual proof that a gesture changed a setting.
- **Combine:** `new MediaStream([...videoTrack, ...appAudioTrack(, micTrack mixed in)])` → `MediaRecorder`.

---

## 2. Decisions (fixed, don't re-decide)

| Topic | Decision | Reason |
|---|---|---|
| Video source | **Tab capture** via `getDisplayMedia` with `preferCurrentTab`. The browser shows a one-time picker; the user picks "This tab". | It captures the real UI, including sliders and toasts, with no compositing code. |
| Audio source | The Web Audio tap (§1), **not** tab or system audio. | It's bit-exact and needs no device routing. |
| Spoken cues | Browser speech (`speechSynthesis`) bypasses Web Audio and is **not** recorded. Show a note in the record card: "Spoken cues aren't recorded; earcons are." | Routing speech would need a TTS engine inside Web Audio, which is out of scope. |
| Format | First supported by `MediaRecorder.isTypeSupported`, in this order: `video/mp4;codecs=avc1,mp4a.40.2` → `video/webm;codecs=vp9,opus` → `video/webm;codecs=vp8,opus` → `video/webm`. | MP4 plays everywhere. Chrome records MP4 natively; Firefox falls back to WebM. |
| Quality | `audioBitsPerSecond: 256000` (stereo), `videoBitsPerSecond: 6_000_000`, video constrained to `frameRate: 30`. | Low audio bitrates smear the fine timing and tone differences HRTF relies on. 30 fps keeps CPU free for hand tracking. |
| Length cap | `CONFIG.RECORD.MAX_MINUTES = 10`. Show a warning at 9 minutes and auto-stop at 10. Collect chunks every 1 s (`start(1000)`). | ~450 MB at 6 Mbps is held in memory until saved. |
| Countdown | 3-2-1 overlay before recording starts, showing "🎧 Best with headphones" (it's captured in the video as a title card). Esc cancels. | Gives the user time to get their hands in place, and tells viewers to put headphones on. |
| Narration mic | Optional checkbox "Include my microphone", off by default. The mic goes **only** into the recording (centred, mono, `echoCancellation: true`), never to speakers. It has its own gain slider. | Lets the user narrate without feedback, and a centred voice doesn't compete with the moving source. |
| Shortcut | `R` starts and stops recording (`R` is free in `keyboard.js`). Esc during the countdown cancels. | |
| Indicator | A red dot with elapsed time `● 01:23` in the top bar while recording. `R` or clicking the dot stops. | |
| File name | `spatial-mixer-YYYYMMDD-HHMMSS.mp4` (or `.webm`), downloaded automatically when recording stops. | |
| Demo HUD | On automatically while recording (`CONFIG.RECORD.HUD_WHEN_RECORDING = true`). Can also be turned on by hand (Visuals → "Demo labels") for people using OBS. | |
| Picker cancelled / unsupported | Show a toast: "Recording needs screen-capture permission. Pick 'This tab'." Offer the **Stage-only** fallback (Phase R4) if it exists. | |
| Study | Recording is disabled while a study task, the localization test or the SUS form is running. | Extra CPU load must not affect study timing data. |

---

## 3. Demo HUD (what it shows)

A large, high-contrast DOM overlay in the bottom-left of the stage. Readable at 720p. It respects `prefers-reduced-motion`.

```
 DRUMS
 ◀ LEFT 60° · slightly up · 1.2 m (close)
 Filter ▮▮▮▮▮▯▯▯▯▯ 48%        ← fades 2 s after the last change
```

| Line | Content | Shown when |
|---|---|---|
| 1 | Name of the grabbed source, or the focused one if nothing is grabbed | Always |
| 2 | Direction in words + degrees, height in words, distance + "close / mid / far" | Always. Bold while the source is grabbed. |
| 3 | Last changed setting with a bar and value | Within 2 s of a change by gesture or slider |
| 4 (A/B) | "3D (HRTF)" ↔ "Plain stereo" banner for 2 s after pressing `S` | After a spatial-mode switch |

Wording rules, in a **pure** module `src/ui/hudText.js` (unit tested):
- Azimuth: |az| < 10° → "CENTRE"; otherwise "LEFT n°" / "RIGHT n°". |az| > 100° adds "behind".
- Elevation: < −10° "low", −10…10° nothing, 10…25° "slightly up", > 25° "high".
- Distance: < 1 m "close", 1–2.5 m "mid", > 2.5 m "far".
- Settings use the same names and units as the side panel (`params.js`).

---

## 4. Phases

### Phase R1: Audio tap + recorder core (½ day)

- [ ] `CONFIG.RECORD = { MAX_MINUTES: 10, WARN_AT_MINUTES: 9, AUDIO_BPS: 256000, VIDEO_BPS: 6000000, FPS: 30, COUNTDOWN_S: 3, HUD_WHEN_RECORDING: true, HUD_SETTING_FADE_MS: 2000 }`.
- [ ] `engine.getRecordStream()`: creates the `MediaStreamAudioDestinationNode` lazily (`channelCount: 2`), connects it after the master analyser, and returns its stream. Disconnects when recording stops.
- [ ] New module `src/record/recorder.js`:
  - `pickMimeType(isSupported)`: **pure**, tested with a fake `isSupported`.
  - `buildFilename(date, mime)`: **pure**, tested.
  - `formatElapsed(ms)` → `"01:23"`: **pure**, tested.
  - `createRecorder({ engine, onTick, onStop })` with `start({ withMic })`, `stop()` and `state`. Handles getting the tab video, combining streams, collecting chunks, the length cap, triggering the download, and stopping every track afterwards (so the browser's "sharing this tab" bar disappears).
  - If the user ends sharing from the browser bar (`videoTrack.onended`), stop and save normally.

**Done when:** a dev-console call records 10 s and the saved file plays with sound in VLC and in Chrome.

### Phase R2: Record UI (½ day)

- [ ] "Record" group in the side panel: **● Record** button, "Include my microphone" checkbox + gain slider (shown when ticked), a muted note about spoken cues, and the format that will be used ("MP4" / "WebM").
- [ ] Countdown overlay (3-2-1 + headphones line). Esc cancels.
- [ ] Top-bar indicator `● mm:ss`. Clicking it stops.
- [ ] `R` shortcut. Add it to the help card (`H`) and the README shortcut table.
- [ ] Toasts: started, warning at 9 min, saved ("Saved spatial-mixer-….mp4"), errors (picker cancelled, recorder error, unsupported browser).
- [ ] Record button disabled during study tasks / localization / SUS, with a tooltip explaining why.

**Done when:** `R` → countdown → recording → `R` → file downloads. Mic narration is audible in the file and **not** through the headphones.

### Phase R3: Demo HUD (½ day)

- [ ] `src/ui/hudText.js` (pure) + `tests/hudText.test.js`: every wording rule from §3, including boundaries (exactly 10°, −10°, 1 m, 2.5 m).
- [ ] HUD overlay element, updated from the existing main loop (`ui.frame`). Update the text only when the wording changes, not every frame.
- [ ] Setting line hooked to the same events that already move sliders (gesture adjust and slider input). Fade after `HUD_SETTING_FADE_MS`.
- [ ] A/B banner on spatial-mode toggle.
- [ ] Visuals → "Demo labels" toggle. Auto-on while recording if `HUD_WHEN_RECORDING`.
- [ ] Doesn't cover the hand cursor's normal working area. Check in both 2D-map and 3D-swapped layouts.

**Done when:** grabbing and sweeping a source updates line 2 smoothly, and a left-hand filter drag shows line 3 with a moving bar.

### Phase R4: Stage-only fallback (`STRETCH`, ½ day)

For browsers or situations where tab capture is refused. It records without any permission picker.

- [ ] An offscreen canvas at 1280×720, redrawn every animation frame. It draws the stage canvas (or 3D canvas, whichever is the main view), the camera overlay in a corner, the spectrum strip along the bottom, and the HUD text drawn directly onto the canvas.
- [ ] `offscreen.captureStream(30)` + the same audio tap → same recorder.
- [ ] Offered automatically when `getDisplayMedia` is missing or the picker is cancelled.

### Phase R5: Docs and checks (¼ day)

- [ ] README: a "Recording a demo" section covering `R`, headphones note, MP4 vs WebM, mic narration, the 10-minute cap, and a link to the shot list below.
- [ ] `TESTING.md`: the human checks below.
- [ ] `NOTES.md`: anything decided during the build.

---

## 5. Tests

| File | Covers |
|---|---|
| `tests/recorder.test.js` | `pickMimeType` order and fallback to `video/webm` / `null`; `buildFilename`; `formatElapsed` (0, 59 s, 10 min) |
| `tests/hudText.test.js` | direction, height and distance wording incl. boundaries; setting value formatting matches `params.js` |

Media APIs (`getDisplayMedia`, `MediaRecorder`) are checked by hand, not mocked.

## 6. Human checks (`HUMAN`, wired headphones)

- [ ] Record a source swept slowly left ↔ right. Play the file back on headphones: the direction matches the video.
- [ ] Swap the headphones (left cup on right ear): the direction flips. This proves the channels weren't mixed together.
- [ ] Press `S` while recording: the 3D vs plain-stereo difference is audible in the file.
- [ ] Sync: with audio cues on (`A`), grab a source. The grab earcon lines up with the visual ripple (within about one frame).
- [ ] Mic on: your voice is in the file, centred, with no echo of the music. Nothing of the mic is heard live in the headphones.
- [ ] fps in the `D` view stays above 20 while recording in camera mode. If not, note the machine in `NOTES.md` and suggest Light mode.
- [ ] Stop sharing via the browser's own bar: the file still saves.
- [ ] Upload a 30 s test clip to YouTube (unlisted): stereo survives (check with the headphone swap test).
- [ ] Firefox: WebM records and plays.

---

## 7. Suggested demo shot list (for the README)

1. Countdown title card: "🎧 Best with headphones."
2. Grab the demo band and sweep it slowly far left → far right. Pause ~1 s at each end.
3. Pull it close, then push it far. Distance is the second-clearest effect.
4. Park it behind you, then press `S` twice for the HRTF ↔ stereo A/B.
5. Left hand: Filter (most audible), then Bass, Reverb and Pitch, one at a time.
6. Several stems spread around the head; move just one.
7. Optional: screen-off mode with earcons, and the localization test.

Up/down and front/back are the weakest cues for viewers, because everyone's ears differ. Don't make them the headline.

## 8. Estimate

| Phase | Time |
|---|---|
| R1 Recorder core | ½ day |
| R2 Record UI | ½ day |
| R3 Demo HUD | ½ day |
| R4 Stage-only fallback (stretch) | ½ day |
| R5 Docs + checks | ¼ day |
| **Total** | **~1¾ days** (~2¼ with R4) |
