# Plan: Jamendo search + better file import

This plan adds two ways to get music into the mixer:

1. **Search Jamendo**, a library of ~600k Creative Commons tracks, and load any result as a track.
2. **Import your own files**, upgraded from "one file at a time" to several files at once, with an option to load several files as the **stems** of one track.

Both feed the **same** path into the audio engine, so every existing feature (grab and move, HRTF, tone controls, reverb, pitch, visuals, study logging) works on every track.

It follows the rules in [IMPLEMENTATION_PLAN.md §0](IMPLEMENTATION_PLAN.md): work phase by phase, run `npm run build` and `npm test` after each phase, keep tunable numbers in `src/config.js`, add no new npm dependencies, and record decisions in `NOTES.md`.

---

## 0. Facts already checked (2026-11-30)

| Question | Answer |
|---|---|
| Can the browser call the Jamendo search API directly? | **Yes.** `api.jamendo.com/v3.0/...` returns `Access-Control-Allow-Origin: *`. |
| Can the browser download the full MP3 and decode it with Web Audio? | **Yes.** A plain `GET` to `prod-1.storage.jamendo.com/?trackid=…&format=mp32` returns `Access-Control-Allow-Origin: <our origin>`. |
| Any catch? | A request with a custom `Range` header triggers a preflight, and the preflight returns **403**. So: **plain `fetch(url)`, no custom headers.** Don't try to stream partial ranges. |
| Do we need a backend or proxy? | **No.** The app stays fully static. |
| Is a key needed? | Yes, a free Jamendo **client ID** (read-only, safe to ship in the browser). |

Why it matters: Spotify could not do this, because its audio is encrypted and its terms forbid processing it. Jamendo hands us plain MP3s that we're allowed to process.

---

## 1. Decisions (fixed, don't re-decide)

| Topic | Decision | Reason |
|---|---|---|
| Key storage | `VITE_JAMENDO_CLIENT_ID` in `.env.local` (already gitignored by `.env*`). | Vite only exposes `VITE_` variables to the browser. |
| No key set | The search box is hidden and a muted line says "Add a Jamendo client ID to enable music search". File import still works. | The app must never break without the key. |
| Audio format | `mp32` (VBR, higher quality). Fall back to `mp31` if the `mp32` fetch fails. | Better quality for HRTF listening. |
| Loading | Download the whole file, then `decodeAudioData`, then add as a track. No streaming playback. | Every existing feature (looping, pitch via `playbackRate`, analysers) expects an `AudioBuffer`. |
| Mono downmix | Imported tracks (Jamendo **and** files) are downmixed to **mono** by default (`CONFIG.IMPORT.DOWNMIX_MONO = true`). | A sound you place at one point in space should be a single point. Stereo width blurs where it seems to come from, and mono also halves memory. |
| Memory cap | At most `CONFIG.IMPORT.MAX_ADDED_TRACKS = 8` added tracks. When adding a 9th, drop the **oldest added track that isn't playing**. Demo tracks are never dropped. | A 4-minute song decodes to ~42 MB in mono (~85 MB in stereo). Without a cap, a long session can crash the tab. |
| Length cap | Reject audio longer than `CONFIG.IMPORT.MAX_DURATION_S = 600` (10 min), with a clear message. | Same memory reason. |
| Multiple files at once | If 2–`CONFIG.IMPORT.MAX_STEMS` (6) files are added together, show a choice: **"One track with N stems"** (default) or **"N separate tracks"**. One file behaves as today. | Stems are the strongest use of a spatial mixer, e.g. drums left and vocals behind you. |
| Stem layout | Stems are spread evenly across azimuth −60°…+60°, elevation 0, distance 1.5. | Matches how the demo tracks start. |
| Stem lengths | All stems start together and loop on their own. If lengths differ by more than 1 s, show a warning toast but still load. | Keeps it simple, and the user sees why things drift. |
| Search UX | Search on Enter, or 400 ms after typing stops. 20 results per page, sorted by `popularity_total`. "Load more" button. A new search aborts the old one (`AbortController`). | Keeps request counts low. |
| Attribution | Under the track selector, show **Title — Artist · licence badge (link) · via Jamendo** for Jamendo tracks. | Creative Commons licences require credit, and so do Jamendo's API terms. |
| Use | Non-commercial (student project / study) only. No downloaded audio gets committed to the repo. | Jamendo's free API tier is for non-commercial use. |

---

## 2. Phases

### Phase J0: Key and config (`HUMAN` + 15 min)

- [ ] **HUMAN:** create a free app at `devportal.jamendo.com` and copy the **client ID**.
- [ ] Create `.env.local` with `VITE_JAMENDO_CLIENT_ID=<id>`. Add `.env.example` (committed) with an empty value.
- [ ] Add `CONFIG.IMPORT = { DOWNMIX_MONO, MAX_ADDED_TRACKS, MAX_DURATION_S, MAX_STEMS, STEM_AZ_SPREAD: 60 }` and `CONFIG.JAMENDO = { API: 'https://api.jamendo.com/v3.0', PAGE_SIZE: 20, DEBOUNCE_MS: 400, FORMAT: 'mp32', FALLBACK_FORMAT: 'mp31' }`.

**Done when:** `import.meta.env.VITE_JAMENDO_CLIENT_ID` is readable in dev.

### Phase J1: One shared "add a track" path (½ day)

Today `engine.addUploadedTrack(file)` does both decoding and adding. Split it so every source uses the same steps.

- [ ] New pure module `src/audio/importTools.js` (no DOM, no network), unit tested:
  - `downmixToMono(ctx, buffer)` → `AudioBuffer`
  - `stemLayout(n, spread)` → `[{az, el, dist}]`
  - `pickEvictions(tracks, currentIndex, max)` → indexes to drop
  - `checkDuration(seconds, max)` → `{ ok, message }`
- [ ] In `engine.js`:
  - `decode(arrayBuffer)` → `AudioBuffer` (+ duration check + optional downmix)
  - `addTrack({ name, stems: [{ name, buffer }], meta })` → index. `meta = { origin: 'demo' | 'file' | 'jamendo', artist?, license?, licenseUrl?, pageUrl? }`. Applies the stem layout and the eviction rule.
  - `addUploadedTrack(file)` becomes a thin wrapper (kept so nothing else breaks).
- [ ] Demo tracks get `meta.origin = 'demo'`.
- [ ] Store `tracks` entries carry `{ name, origin, artist, license, licenseUrl }` so the UI can show credit.
- [ ] Eviction updates `trackIndex` correctly, so the playing track never changes underneath the user.

**Done when:** tests pass. Uploading one file works exactly as before (now mono). `[` and `]` and the right-hand swipe still cycle through all tracks.

### Phase J2: Better file import (½–1 day)

- [ ] `<input type="file" multiple accept="audio/*">`. The drop handler takes **all** dropped files, not just `files[0]`.
- [ ] One file → separate track (as today).
- [ ] 2–6 files → a small card: **"Combine as one track with N stems"** (default, focused) / **"Add as N separate tracks"**. Stem names come from the file names (`drums.wav` → "drums").
- [ ] More than 6 files → offer "separate tracks" only, with a note on the limit.
- [ ] Decode files one after another, with a progress toast ("Adding 3 of 5…"). Report failures per file ("bass.flac could not be decoded") without cancelling the others.
- [ ] Track name for combined stems: the common prefix of the file names, or "Imported stems".

**Done when:** dropping `drums.wav`, `bass.wav` and `vox.wav` gives one track with three grabbable sources spread left to right.

### Phase J3: Jamendo client (½ day)

- [ ] New module `src/music/jamendo.js`:
  - `searchTracks(query, { offset, signal })` → `GET /tracks/?client_id&format=json&limit&offset&search=<q>&order=popularity_total&audioformat=mp32&include=licenses`
  - `parseTracks(json)`: **pure**, unit tested with a saved fixture in `tests/fixtures/jamendoSearch.json`. Returns `[{ id, title, artist, durationS, audioUrl, license, licenseUrl, pageUrl, imageUrl }]`. Skips entries with no `audio` URL.
  - `fetchTrackAudio(track, { signal, onProgress })` → `ArrayBuffer`. Plain `fetch`, **no custom headers** (see §0). Read `response.body` to report progress from `Content-Length`. On failure, retry once with the `mp31` URL.
- [ ] Errors map to friendly messages: offline, `headers.code !== 0` from the API (bad key or rate limit), HTTP error, decode error.
- [ ] Results with `durationS > MAX_DURATION_S` are shown greyed out with "too long".

**Done when:** `parseTracks` tests pass, and a manual call in the dev console returns results and an `ArrayBuffer`.

### Phase J4: Search UI (1 day)

Place it in the side panel, under **Track**:

```
Track   [ Demo Band        ▾ ]  [+ Add]
        Lo-fi Morning — Some Artist · CC BY-NC · via Jamendo

Find music
[ search Jamendo…                 ]
  ▶ Title            Artist      3:42  CC BY   [Add]
  ▶ Title            Artist      2:58  CC BY-SA [Add]
  …                                   [Load more]
```

- [ ] Search input, result list (title, artist, duration, licence badge), **Add** per row, **Load more**.
- [ ] While a track downloads: the row shows a progress bar, and Add becomes Cancel. After decoding, the track is added **and selected**, and the existing toast "♪ … grab it and move it!" appears.
- [ ] A track that's already added shows "Added". Clicking it selects that track.
- [ ] Credit line under the track selector for the current track (hidden for demo and file tracks).
- [ ] Keyboard: shortcuts are already ignored while typing in an input (`keyboard.js`). Check that `Space`, `[`, `]` and `1`–`5` don't fire inside the search box. Escape inside the box clears it.
- [ ] Accessibility: results are a list of buttons with labels like "Add Title by Artist, 3 minutes 42". When audio cues are on (`A`), speak "Loaded <title>".
- [ ] Matches existing styles in `layout.css`. No new fonts or frameworks.

**Done when:** you can search "ambient", add a result, and grab and move it with your hand or mouse.

### Phase J5: Logging, docs, checks (½ day)

- [ ] Logger: a `track_loaded` event with `origin`, `trackName` and the Jamendo `id`, so study CSVs record what was playing.
- [ ] Study note in `TESTING.md`: tasks T1–T5 keep using the **demo tracks** (no network, the same for every participant). Jamendo is for free exploration only.
- [ ] README: a "Music" section covering the key setup, search, multi-file and stems import, the memory and length limits, and the licence/credit note.
- [ ] `NOTES.md`: any decision not covered here.

---

## 3. Tests (vitest, no network)

| File | Covers |
|---|---|
| `tests/importTools.test.js` | mono downmix averages channels, stem layout (1, 2, 6 stems), eviction never drops demo or current track, duration check |
| `tests/jamendo.test.js` | `parseTracks` on fixture; skips missing audio; API error header → error |

Network and audio decoding are checked by hand (below), not in unit tests.

## 4. Human checks (`HUMAN`, headphones on)

- [ ] No `.env.local`: the app starts, search is hidden, file import works.
- [ ] Search "piano", add a track: it plays, can be grabbed and moved, tone controls work, and the credit line shows.
- [ ] A new search while a track downloads cancels cleanly.
- [ ] Turn Wi-Fi off and search: you get a friendly message and no crash.
- [ ] Drop 3 stem files and pick "one track": 3 sources spread out, all in sync.
- [ ] Add 10 tracks: the oldest added ones disappear from the list, and the one playing is never removed.
- [ ] A 15-minute file is rejected with a clear message.
- [ ] Swipe / `[` `]` cycles through demo, file and Jamendo tracks.
- [ ] fps in `D` debug view is unchanged while idle after adding tracks.

## 5. Estimate

| Phase | Time |
|---|---|
| J0 Key + config | 15 min |
| J1 Shared add path | ½ day |
| J2 File import | ½–1 day |
| J3 Jamendo client | ½ day |
| J4 Search UI | 1 day |
| J5 Logging + docs | ½ day |
| **Total** | **~3–3½ days** |

## 6. Out of scope (possible stretch)

- Splitting a normal song into stems automatically (e.g. Demucs). Heavy, and needs a separate model or server.
- Remembering imported files between reloads (IndexedDB).
- Spotify / Apple Music: their audio is encrypted and can't be processed (see conversation of 2026-11-30).
