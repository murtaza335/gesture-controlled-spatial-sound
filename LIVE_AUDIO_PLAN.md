# Plan: Listen to another browser tab (Spotify web and more)

This plan adds a **"Listen to a tab"** sound source. The user plays music in another browser tab (for example open.spotify.com), shares that tab with the mixer, and the mixer can then:

1. **Visualize it**: the room, waves, beams and Bass / Mid / High meters react to the live music.
2. **Place it in space**: the live sound becomes a sound you can grab and move around your head, with the same tone controls, room and 3D sound as any other track.
3. **Split it into three movable sounds** (Bass, Mid, High), a stand-in for stems that a live stream doesn't have.

No server, no Spotify login, no Spotify API. The mixer only listens to what the browser already plays. The audio never leaves the computer.

It follows the rules in [IMPLEMENTATION_PLAN.md §0](IMPLEMENTATION_PLAN.md): work phase by phase, run `npm run build` and `npm test` after each phase, keep tunable numbers in `src/config.js`, add no new npm dependencies, and record decisions in `NOTES.md`.

---

## 0. What is possible, and what is not

| Question | Answer |
|---|---|
| Can we use Spotify's API to get the sound? | **No.** Its audio is encrypted and its terms forbid processing it. The audio-analysis endpoints are closed to new apps. This is why [MUSIC_SOURCES_PLAN.md](MUSIC_SOURCES_PLAN.md) uses Jamendo. |
| Can the page capture sound from another tab? | **Yes, in Chrome, Edge and other Chromium browsers.** `navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })` shows a picker. If the user picks a tab and ticks **Share tab audio**, we get an audio track of that tab. |
| Does "another browser" work? | **Only if it is another Chromium tab or window.** Chrome's picker lists Chrome tabs only. A Firefox or Safari tab is not shareable. Whole-screen **system audio** capture is available on Windows and ChromeOS, **not on Linux or macOS**. |
| Spotify in Firefox, or the Spotify desktop app, on Linux? | Use the optional **Phase 7** (a PipeWire "Monitor of …" input device through `getUserMedia`). It works with any app on Linux. |
| Does it work in Firefox or Safari as the *mixer's* browser? | **No.** Neither supports audio in `getDisplayMedia`. The button hides itself there. |
| Can we seek, loop, change speed or pitch? | **No.** A live sound is not a file. The deck is disabled while a live source is active. |
| Can we separate drums, vocals and so on? | **No**, not real stems. We can split by pitch range into Bass / Mid / High (Phase 5), which is a loose stand-in. |

### Things to confirm in a 30-minute test (Phase 0)
These come from the browsers' behaviour as I know it, and I have **not** tested them. Phase 0 settles each one before any app code changes:

1. Does Chrome include the audio of **Spotify's web player** (protected audio) in tab capture?
2. Does the audio track keep running if we **stop the video track**? (`video: true` is required, but we only want sound.)
3. Does `suppressLocalAudioPlayback: true` silence the shared tab for the user, so they hear the sound only through the mixer?
4. How much **delay** does the capture add? (Measure it by clapping, or by comparing waveforms.)
5. Does a `MediaStreamAudioSourceNode` made from this stream play without extra tricks (some Chrome versions needed the stream attached to a muted audio element)?

---

## 1. Decisions (fixed, don't re-decide)

| Topic | Decision | Reason |
|---|---|---|
| Where it lives | A **"Listen to a tab"** button in the **Sounds** tool, next to "add a file". The live sound appears as a normal track named **Live sound**. | One place, same mental model as adding a file. |
| First-use mode | **Just visualize**: the mixer shows the music but does not play it. Spotify keeps playing through the speakers as usual. | No double sound, no delay problem, and nothing to set up. The "wow" comes in one click. |
| Second mode | A switch, **Hear it here**: the mixer plays the music in 3D, and the shared tab is muted locally. | The spatial part. Needs the tab muted or the user hears two copies. |
| Hide the original | Ask for `suppressLocalAudioPlayback: true`. If Phase 0 shows it doesn't work, show one line of help: "Lower the Spotify tab's volume to zero in Spotify itself, or share a different tab." | Muting the browser tab can also silence the capture, so we don't suggest it. |
| Prevent a feedback loop | Ask for `selfBrowserSurface: 'exclude'` so the mixer's own tab is not offered. | Sharing the mixer's own tab would feed its sound back into itself. |
| Capture settings | Audio constraints `echoCancellation: false, noiseSuppression: false, autoGainControl: false`. Video: low (`frameRate: 1`, small). | Music must be untouched, and we throw the video away. |
| Video track | Stop it right away if Phase 0 shows the audio survives. If not, keep it and ignore it. | The user's "sharing" indicator may stay on. That is fine and honest. |
| Stereo or mono | **Keep stereo** in Visualize. In **Hear it here**, downmix to **mono** by default, with a choice **Wide** (Left and Right as two sounds at −35° and +35°). | A sound at a point should be one point. Wide gives a stage without losing the stereo feel. |
| Start level | Ramp the sound in over 0.3 s to 0.8, and ride through the existing limiter. | Live music has an unknown loudness. |
| Deck | While live: hide or disable timeline, seek, speed, loop, hot cues and "next/previous track". Show a small **LIVE** badge. | None of them apply to a stream. |
| Recording (`R`) | **Disabled while a live source is active**, with the tooltip "Recording is off while you listen to a tab." | Avoids recording other people's music by accident. |
| Ending | When the user clicks the browser's **Stop sharing** (the track's `ended` event), fade out, switch back to the previous track, and show a toast "Tab sharing stopped". | Never leave the app in a silent, confused state. |
| Privacy | No audio is stored, uploaded or logged. Show one line: "Your music stays on this computer." | Matches how the app already works (fully static). |
| Browser support | Hide the button when `getDisplayMedia` is missing, and show a one-line note ("Tab audio needs Chrome or Edge") in Setup › Help and access. | Never offer a button that can't work. |

---

## 2. How it fits the current code

Facts from reading the code (2026-12-05):

- [src/audio/engine.js](src/audio/engine.js) builds each sound from a `SoundSource` ([src/audio/soundSource.js](src/audio/soundSource.js)): **buffer → tone chain → reverb → 3D or stereo panner → analyser → bus**. The analyser per sound already drives the colours and levels in the room.
- `SoundSource` starts with an `AudioBufferSourceNode` (a file in memory). Seeking, looping, speed and pitch all depend on it.
- The master analyser (`engine.analysers.master`) feeds the waves, the frequency ring and the meters. Recording taps the master after that ([src/record/recorder.js](src/record/recorder.js)).
- `engine.loadTrack(index)` makes the sources from `track.stems`. A **track** is `{ name, stems:[{ name, buffer, az, el, dist }] }`.

**Idea:** a live sound is the same chain with a different **start**. Instead of an `AudioBufferSourceNode`, the head of the chain is a `MediaStreamAudioSourceNode`. Everything after it stays the same, so tone, room, 3D sound, visuals and the mixer all keep working for free.

---

## 3. Phases

### Phase 0: Spike and confirm (`HUMAN` + 30 min) — DONE 2026-12-05, all five answers are "yes" (see NOTES.md)

A throwaway page (not committed), `spike-live.html` in the scratchpad, that:
- calls `getDisplayMedia` with the constraints above,
- shows an analyser bar graph from the shared audio,
- plays it back through `ctx.destination` when a checkbox is ticked.

**Test with:** Spotify web in a second Chrome tab, then YouTube in a second tab.
**Write the answers to the five questions in §0 into `NOTES.md`.** If question 1 is "no", the plan changes: stop and use Phase 7 as the main route instead.

**Done when:** all five answers are written down. **Result:** Spotify web's audio is captured, the audio survives stopping the video, the shared tab is silenced locally, no echo was heard, and the plain stream works. Phases 1 to 4 can start.

### Phase 1: The capture module (½ day) — DONE 2026-12-05 (`src/audio/liveCapture.js`, `tests/liveCapture.test.js`; the console check moves to Phase 2, when the engine imports it)

New file `src/audio/liveCapture.js`, with **pure helpers separated from browser calls** so they can be tested in Node:

- `isLiveCaptureSupported(nav)`: true if `nav.mediaDevices?.getDisplayMedia` exists.
- `buildCaptureConstraints(cfg)`: returns the `getDisplayMedia` options (low-rate video, audio untouched, `selfBrowserSurface: 'exclude'`, `suppressLocalAudioPlayback` as the mode needs).
- `describeCaptureError(err)`: turns `NotAllowedError` (user cancelled), `NotFoundError`, `AbortError` and "no audio track" into short plain sentences. "No audio track" means the user didn't tick **Share tab audio**, so the message says exactly that.
- `startLiveCapture({ mode })`: asks the picker, checks `getAudioTracks().length`, stops video if allowed, and returns `{ stream, label, stop() , onEnded(cb) }`.

Add `CONFIG.LIVE = { START_GAIN: 0.8, RAMP_S: 0.3, VIDEO_FPS: 1, WIDE_AZ: 35, BANDS: [200, 2500] }`.

**Tests (`tests/liveCapture.test.js`):** support check on fake `navigator` objects; the constraints for both modes; each error mapped to its sentence; "no audio track" detection.

**Done when:** `npm test` passes and a console call in the running app can start and stop a capture.

### Phase 2: A live source in the engine (1 day) — BUILT 2026-12-05; waiting for the manual console check below

1. **`SoundSource`** accepts either `buffer` or `stream`. With `stream`, the head of the chain is `new MediaStreamAudioSourceNode(ctx, { mediaStream })`. The buffer-only parts (`restartAt`, `position`, `setSpeed`, the pitch → `playbackRate` link) become safe no-ops when `this.live` is true.
2. **Add an output gate** after the analyser and before the bus: `analyser → gate → attentionGain → bus`. Hold it at 1 normally, 0 in *Just visualize*. The analyser sits **before** the gate, so the visuals keep moving while nothing is heard.
3. **`engine.addLiveTrack(capture)`** appends `{ name: 'Live sound', live: true, stems:[{ name:'Live', stream, az:0, el:0, dist:1.5 }] }` and returns its index. `loadTrack` handles `live` tracks: no `Transport` duration (use a flag), no loop.
4. **`engine.setLiveMonitor(on)`** sets the gate (1 for *Hear it here*, 0 for *Just visualize*) with a short ramp.
5. **`engine.stopLive()`** fades out, disconnects, stops the stream tracks, and removes the live track.
6. **Audit step:** search for every use of `engine.transport`, `track.stems[0].buffer`, `.buffer.duration`, `loadTrack`, `restartAt` and the deck's seek / speed / cue code. List each in `NOTES.md` with the guard it needs. (Known hits: [src/audio/engine.js:97](src/audio/engine.js), [src/audio/engine.js:355](src/audio/engine.js).)

**Tests:** extract any new maths (gate target values, band edges) into `src/audio/liveMath.js` and test it. `engine` itself needs a browser, so it is covered by Phase 6's manual list.

**Done when:** from the console you can load a live track, hear it in 3D, switch the gate, and stop it cleanly with no errors and no leftover audio.

### Phase 3: The button and the states (1 day) — BUILT 2026-12-05 (Sounds panel checked in a real browser without sharing; the sharing itself needs the manual list in TESTING.md)

In the **Sounds** tool ([src/ui/toolPanels.js](src/ui/toolPanels.js)):

- **Listen to a tab** button (hidden when unsupported).
- Before the picker opens, a one-time helper card with three short steps and a picture-free layout:
  1. Play music in another Chrome tab.
  2. Press **Choose tab**.
  3. Pick that tab and tick **Share tab audio**.
- After connecting: the track named **Live sound** with a **LIVE** badge, a mode switch (**Just visualize** | **Hear it here**), and a **Stop** button.
- **Deck while live:** timeline, speed, loop, hot cues, previous / next are disabled with the tooltip "Not available for live sound". The Play button becomes a mute of the live sound (the stream can't pause).
- **Record** is disabled with its tooltip (decision above).
- Toasts for: connected, "no audio shared — tick Share tab audio", cancelled (silent, no toast), stopped by the browser.
- Status chip: the existing "How you hear" chip says **Live · 3D sound** or **Live · visualizing**.

**Done when:** a first-time user can connect Spotify web and see the room react in **under 30 seconds**, with no help from this plan.

### Phase 4: Make the visuals feel right for live sound (½ day)

Live music has no known loudness or key, and the room's "reactivity" was tuned on files.

- Add a gentle **auto level** for live sources only: track a slow running peak and scale the **visual** level (never the audio) so quiet and loud songs both look alive.
- Check the Bass / Mid / High meters and the beams at three loudness levels (quiet podcast, loud song, silence). Silence must look calm, not frozen or flickering.
- Respect the existing flash limiter ([src/visuals/flashLimiter.js](src/visuals/flashLimiter.js)). Loud live music must not push flashes past its limit.

**Tests:** the auto-level maths in `liveMath.js`: a quiet input rises, a loud one is held, silence decays and never divides by zero.

**Done when:** three different songs look good with no settings changed.

### Phase 5: Bass / Mid / High as three movable sounds (1 day, optional but recommended)

A stand-in for stems. In **Hear it here**, add a switch **One sound | Three bands**.

- Split the live stream with crossovers at `CONFIG.LIVE.BANDS` (200 Hz and 2500 Hz): two cascaded biquads per edge so the bands add back up to the original without a bump.
- The live track gets **three stems** (Bass, Mid, High) fed from the same stream, placed at −40°, 0°, +40° like the demo stems.
- The user can grab the bass and swing it behind them while the high end stays in front.

**Tests:** the crossover set-up returns the right filter list and frequencies; band edges are in order and inside 20 Hz–20 kHz.

**Done when:** the three bands sum to a sound that matches the original when all three sit at the same spot, and each can be moved on its own.

### Phase 6: Hardening, docs and manual test (½ day)

- Reconnect: if the user starts a second capture, stop the first first.
- Closing the shared tab ends the track; verify the app recovers.
- Switching to a normal track while live: stop the capture and confirm the browser's "sharing" indicator goes away.
- Context suspend / resume (laptop sleep): the stream may die; handle `ended`.
- Update [README.md](README.md) (a "Listen to a tab" row in the table), [TESTING.md](TESTING.md) (the checklist below), and [NOTES.md](NOTES.md) (the Phase 0 answers and decisions).

**Manual checklist (add to TESTING.md):**
1. Spotify web in Chrome tab B, mixer in tab A → connect → bars move within 1 s.
2. *Just visualize*: no double sound; original keeps playing normally.
3. *Hear it here*: only one copy of the sound; moving the sound changes where it is heard.
4. Pause Spotify → room calms. Resume → room returns.
5. Click Chrome's **Stop sharing** → toast, back to the previous track.
6. Cancel the picker → nothing changes, no error toast.
7. Share without ticking audio → clear message.
8. Open in Firefox → button hidden, note in Help.
9. Record button disabled while live; enabled again after.
10. Three bands: grab Bass, move it; Mid and High don't move.

### Phase 7 (optional): Use a monitor input on Linux (½ day)

For Spotify in **Firefox** or the **Spotify desktop app**.

- A second choice in the same helper card: **Use a system input**.
- `getUserMedia({ audio: { deviceId, echoCancellation:false, noiseSuppression:false, autoGainControl:false } })`.
- List `enumerateDevices()` after permission. Highlight devices whose label contains **"Monitor of"** (PipeWire / PulseAudio). Remember the choice in `localStorage`.
- Everything after the stream (gate, modes, bands) is shared with Phase 2.
- Explain in one sentence that the browser will ask for **microphone permission** and that nothing is recorded.

**Done when:** Spotify desktop on Fedora shows in the room through the monitor input.

---

## 4. Risks

| Risk | Likelihood | What we do |
|---|---|---|
| Spotify web's protected audio is **silent** in tab capture | Medium (unconfirmed) | Phase 0 settles this first. If silent, Phase 7 becomes the main route. |
| Capture adds noticeable **delay** in *Hear it here* | Likely a little | Measure in Phase 0. Show the delay in the existing latency display. *Just visualize* has no audible delay. |
| User hears **two copies** | Medium | Visualize is the default. In *Hear it here*, use `suppressLocalAudioPlayback`, with plain help text if it fails. |
| User shares the **mixer's own tab** (feedback) | Low | `selfBrowserSurface: 'exclude'`. |
| User forgets **Share tab audio** | High for first-timers | The helper card step 3 and a precise error message. |
| Capture uses CPU all the time | Low | Video at 1 fps and stopped when possible; the analysers are already running. |
| Another user's **music is recorded or shared** | Low | Recording is disabled while live. |
| Breaks existing features that assume a buffer | Medium | The Phase 2 audit and guards, plus the full existing test run after each phase. |

---

## 5. Order and effort

| Phase | What | Effort |
|---|---|---|
| 0 | Spike and confirm | 30 min |
| 1 | Capture module + tests | ½ day |
| 2 | Live source in the engine + audit | 1 day |
| 3 | Button, states, deck lock | 1 day |
| 4 | Visual tuning for live sound | ½ day |
| 5 | Three bands (optional) | 1 day |
| 6 | Hardening, docs, manual test | ½ day |
| 7 | Linux monitor input (optional) | ½ day |

**Smallest useful version = Phases 0 to 4** (about 3 days): connect a tab, watch the room react, optionally hear it in 3D.

## 6. Out of scope

- Spotify login, playlists, "now playing" titles or cover art (needs the Spotify API; none of it gives audio).
- True stem separation of a live song.
- Seeking, looping, pitch or speed on a live sound.
- Saving or exporting anything captured from a tab.
- Capturing from a non-Chromium browser's tab.

---

## Phase 2 manual check (needs a person with Chrome)
1. `npm run dev`, open `http://localhost:5173/studio.html`, press Start (mouse mode is fine).
2. Play music in another Chrome tab.
3. In the studio tab's console: `await gsamLive.start()`, choose the music tab, tick **Share tab audio**. Expect: a track named "Live sound", the room reacting, **no** sound from the studio, and the music still playing normally in its own tab.
4. `gsamLive.stop()`, then `await gsamLive.start({ hear: true })`. Expect: the music tab goes quiet and the studio plays it in 3D. Grab the sound and move it.
5. `gsamLive.hear(false)` then `gsamLive.hear(true)` switches between watching and hearing.
6. Click Chrome's **Stop sharing**. Expect: the toast "Tab sharing stopped" and the first track back.
7. Start again, then press `]` to change track. Expect: sharing ends (Chrome's indicator disappears).
