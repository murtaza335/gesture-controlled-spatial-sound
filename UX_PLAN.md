# Plan: one connected, easy interface

The app does a lot: place sounds, orbit, mix, three rooms, five club styles, reactive lights, hands, head tracking, recording and study tools. Each feature works, but each was added as its own panel or drawer tab. A new user now meets a crowded toolbar, a 10-tab Settings drawer, a Deck, a mixer panel and a help sheet, and has no way to just watch the room.

This plan turns that into **one studio built around two things: the sound you picked and the room you are in.** Every tool either changes the picked sound or the room, and every tool says what it is connected to.

Design mock-ups (clickable): Studio, Watch mode, Setup and this plan, on the canvas *Spatial Mixer — Easy-to-use UI Redesign*.

It follows [IMPLEMENTATION_PLAN.md §0](IMPLEMENTATION_PLAN.md): one phase at a time, `npm run build` and `npm test` after each, tunable numbers in `src/config.js`, no new npm dependencies, decisions in `NOTES.md`. It keeps the rules of [UI_PLAN.md](UI_PLAN.md) (contrast, sizes, keep every element `id`).

---

## 1. What is wrong today

Checked against `index.html`, `ui.js`, `deck.js` and `djDrawer.js` on 2026-12-05.

| Problem | Where | Effect on a new user |
|---|---|---|
| Settings drawer has **10 tabs**: Display, Accessibility, Head tracking, Calibration, Recording, Study, Visuals, Room, Motion, Mixer. | `index.html` drawer + `djDrawer.addPage` | Too many names to read (Hick's law). Tab names are about the app's insides, not the user's goals. |
| Things that belong together are split. Head tracking holds world picker, scenes, camera view and room ambience; Visuals and Room are separate tabs; calibration has its own tab with two buttons. | drawer sections | "Where is the club style?" has no guessable answer. |
| Study tools (participant ID, CSV export) are shown to every user. | Study tab | Noise for 99% of users. |
| The toolbar has 4 labelled segment switches (Sound, Output, Control with, plus quality in the drawer) in jargon: *HRTF, Orbs, Speakers*. | toolbar | Users must understand audio terms before they can start. |
| No full-screen view of just the room. Immersive mode (I) exists but is tied to head tracking and lives inside the Head tracking tab. | `btnImmersive` | The best-looking part of the app is always half covered. |
| Two places change sound: the right panel (per-sound tone) and the Mixer tab (whole-song EQ), with no link between them. Kills in the Mixer and bass lights in Visuals are linked in sound but not on screen. | panel, Mixer tab, Visuals tab | Features feel separate even where they really are connected. |
| Most controls are text buttons and small segments; icons are rare and mostly Unicode arrows (◀ ▶ ⤢ ⚙). | toolbar, view buttons | Hard to scan; looks like a settings form, not an instrument. |

---

## 2. Goals and rules

1. **First minute without reading:** a new user can play, pick a sound, move it, and enter Watch mode without opening Setup or Help.
2. **One idea, one place.** Each control lives in exactly one home. Shortcuts may open it from elsewhere, but never a copy.
3. **Everything is connected and says so.** Picking a sound anywhere picks it everywhere. Every tool panel ends with a one-line *Connected* note that names what it affects.
4. **Icons first, words always.** Every tool has an icon *and* a short label (no icon-only buttons except universal ones: play, previous, next, close). Tooltips show the shortcut key.
5. **Plain words.** "Headphones / Speakers" instead of "HRTF / Stereo"; "Each sound its own spot / The club speakers" instead of "Orbs / Speakers"; "How strongly the room reacts" instead of "Sensitivity".
6. **Progressive disclosure.** Everyday controls on screen; tuning in tool panels; rare setup in Setup; research tools behind `?study`.
7. Keep UI_PLAN.md rules: text ≥ 4.5:1, control edges ≥ 3:1, targets ≥ 44 px (40 px minimum in dense bars), visible focus, reduced motion respected.

---

## 3. The new structure

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ ◉ Spatial Mixer  [◀ Demo Band ▶ +]  (▶❚❚)        (🎧 3D sound) (🖱 Mouse) │ ●Rec  ⛶ Watch F  ⚙  ? │  top bar
├────┬────────────────┬───────────────────────────────────────────┬─────────────────────┤
│ ●●● │ TOOL PANEL     │                                           │ PICKED SOUND        │
│Sounds│ one tool at   │          STAGE                            │ ● Vocals            │
│ ↻   │ a time         │     Map  |  3D room                       │ Front-left · 1.2 m  │
│Move │                │          (orbs, head, orbit ring)          │ Mute Solo Orbit     │
│ ☰   │ …              │                                           │ TONE 1 Bass …       │
│Mix  │                │  [mini 3D room]                           │      5 Reverb       │
│ ⌂   │ Connected · …  │                                           │                     │
│Room │                │                                           │                     │
│ ∿   │                │                                           │                     │
│Lights│               │                                           │                     │
├────┴────────────────┴───────────────────────────────────────────┴─────────────────────┤
│ −10  00:42  ▁▃▅▇▅▃▁ [1]▁▃▅▇ [2] ▅▃▁  02:13  +10 │ Speed 1.00× │ Loop                     │  deck
└──────────────────────────────────────────────────────────────────────────────────────┘
```

### 3.1 Top bar: things you touch every minute

| Item | Replaces | Notes |
|---|---|---|
| Track pill: previous, title + BPM + sound count, next, add file | track group | Title instead of a `<select>`; clicking the title opens the track list. |
| Big round Play | `btnPlay` | Same id. |
| **Status chips**: "🎧 3D sound", "🖱 Mouse" (or ✋ Hands / 🙂 Head) | Sound, Output and Control-with segments | A chip shows what is on; clicking it opens that card in Setup. `S` and `M` still toggle directly. |
| Rec | `btnRecord` | Same id and behaviour. |
| **Watch (F)** | — (new) | See §4. Highlighted as the one "show-off" action. |
| Setup ⚙, Help ? | Settings, Help | Setup is the new drawer (§5). |

### 3.2 Tool rail and tool panel: five tools, one open at a time

The rail is a column of 60 px icon buttons with labels. Clicking a tool fills the 300 px panel next to it; clicking the active tool again collapses the panel so the stage grows. Keys: `1`–`5` are taken by tone, so use `Alt+1…5`, and the tools' own existing keys still work (`G`, `P`, `N`).

| Tool | Icon | Contains (moved from) | Connected note |
|---|---|---|---|
| **Sounds** | three dots | Sound list (right panel), copy sound (`+`), add file, remove copy | "The sound you pick here lights up on the stage and fills the card on the right." |
| **Move** | circular arrow | Orbit on/off, lap time, direction, who moves (all / only picked), spread evenly (Motion tab, Deck spin) | "Orbiting sounds show a purple ring. Grab one and it stops; let go and it carries on." |
| **Mix** | three faders | Low/Mid/High with Kill, sweep filter, echo, then "Open the full mixer" for flanger, width, channel strips, cues, saved mixes (Mixer tab) | "Bass, Mid and High are the same three colours the room lights up with." |
| **Room** | house | World cards (DJ Space / Still Lake / Stone Hall), club style chips, colour swatches, scenes (Club / Forest / Cathedral), room echo (Head tracking tab, Room tab) | "The room you pick here is what Watch mode shows full screen." |
| **Lights** | pulse line | "How strongly the room reacts" slider, the *what moves with what* legend with show/hide per layer, advanced trims (Visuals tab, Deck sensitivity) | "Kill Bass in Mix and the bass lights go still, so you see and hear it at once." |

### 3.3 Picked-sound card (right)

Always shows the picked sound: colour, name, where it is in words ("Front-left · 1.2 m", "· orbiting every 20 s"), Mute / Solo / Orbit, and its five tone sliders numbered 1–5 to match the left-hand finger gesture. This is the old right panel, minus the sound list (now in Sounds) and with the per-sound parts of the Mixer channel strip (mute, solo, orbit) moved in.

The "Focused / All sounds" switch goes away: per-sound tone lives here; whole-song tone lives in Mix.

### 3.4 Stage

- Segmented **Map | 3D room** at top-left replaces the hover-only "⤢ Swap view" buttons (`V` still swaps).
- The small picture of the other view stays bottom-left, labelled "3D ROOM · LIVE" or "MAP".
- One short hint at top-right that changes with the input: mouse, hands or head.
- The orbit ring, the picked sound's halo and the listener's headphones icon are drawn on both views.

### 3.5 Deck

Timeline with the waveform drawn in it, hot cues as numbered flags on the timeline, ±10 s, speed, loop. Sensitivity and spin leave the Deck (now in Lights and Move), so the Deck is only about *time*.

---

## 4. Watch mode (new)

A full-screen view of just the room and the waves.

- **Enter:** `F` or the Watch button. *(Built: no double-click entry, because double-clicking the 3D view already recentres head tracking.)* `F` (and `B`) already answer "front" / "back" in the study's front/back test (`keyboard.js`); keep that while a front/back trial is running and use `F` for Watch mode the rest of the time. Uses the Fullscreen API on the whole app root; if refused (iframe, Safari quirks), falls back to hiding all chrome in the window.
- **Shows:** the current 3D world filling the screen, the outside camera slowly drifting (inside camera if head tracking is on). The 2D map is hidden.
- **Controls island** at the bottom centre: previous, play/pause, next, track name and time, *React* slider (sensitivity), room switch (Club / Lake / Hall), Orbit on/off. Top-left: *Leave Watch mode (Esc)*. Top-right: three small Bass / Mid / High meters in the legend colours.
- **Auto-hide:** after 2 s without mouse movement the island, meters and cursor fade out (`controlsFade`, 400 ms). Any mouse move, touch or key brings them back. With *Calm motion* on, fades are instant.
- **Keys still work:** Space, `[` `]`, `G`, `N`, `Shift+1/2/3` kills, `R` record.
- **Immersive mode** becomes "Watch mode + head tracking": pressing `I` enters Watch mode and turns head tracking on, so there is one full-screen mode, not two. *(Built as a first step: Watch mode is its own state; `I` still opens immersive mode, and the Watch button or `F` steps back out of it. Merging the two touches First Night and head tracking, so it is left for a later step.)*
- Quality: Watch mode uses the same detail level as the studio; the quality governor keeps working.

---

## 5. Setup (replaces the 10-tab Settings drawer)

A full-height sheet with **four cards** on the left. Each card shows its current state under its title ("Mouse", "3D for headphones · Each sound its own spot"), so the user can see their setup without opening anything.

| Card | Choices (big picture buttons with one-line descriptions) | Toggles | Moved from |
|---|---|---|---|
| **How you control** | Mouse · Your hands · Your head | Fit to my reach (calibrate, `C`), Show my camera, Recentre (`Z`, head only) | Control-with segment, Calibration tab, Head tracking toggle |
| **How you hear** | Listening on: Headphones · Speakers. Sound comes from: Each sound its own spot · The club speakers | Look to listen (`L`, head only) | Sound and Output segments, Head tracking tab |
| **How it looks** | Picture: Full 3D · Light. Detail: Automatic · Always high · Always low | Calm motion, Big labels | Display tab, quality and detail segments |
| **Help and access** | — | Spoken cues (`A`), Screen off (`X`), Record my microphone (+ level), Show the tour for new users; buttons: Replay intro, Play First Night, All shortcuts | Accessibility, Recording tabs, intro and story buttons |

- **Search box** at the top filters across all cards ("echo" shows the Mix tool's echo and jumps there).
- **Study** card appears only with `?study` in the URL (or after a study run has been started), as a fifth card.
- Choices that need something else say so and offer it: picking *The club speakers* without the club room shows "Switch to DJ Space?" with a button.
- `,` opens Setup; Esc or Done closes it. The music keeps playing.

---

## 6. How the features connect

These links are the heart of the redesign. Each one is a small piece of shared state plus a visible cue.

| When the user… | …this also happens | Visible cue |
|---|---|---|
| Picks a sound (list, stage orb, 3D object, hand pinch, `←` `→`) | It becomes the picked sound everywhere: card, list, stage halo, Move's "Only Vocals" choice, Mix's channel strip | Halo + card colour |
| Turns Orbit on | Orbit ring on map, purple orbit icon on each moving sound in the list, card says "orbiting every 20 s" | Purple ring |
| Grabs an orbiting sound | Its orbit pauses; resumes from the drop point | Ring breaks around it |
| Kills Bass in Mix | The bass layers in Lights dim to show they are still; Bass meter in Watch mode drops | Greyed legend row |
| Picks a room | Room echo changes; Watch mode will show it; "club speakers" choice becomes available only in DJ Space | Room name in the mini view |
| Changes club colours | Lights legend swatches update to the new colours | Swatches |
| Switches to Your head | Look to listen appears; stage hint changes; `I` becomes available | Head chip in the top bar |
| Starts recording | Rec button turns red with time; Watch mode keeps a small red dot | Red dot |
| Starts a study run | Mix, Move, speed and Lights lock with a note saying why | Lock icon on the rail tools |

Implementation: a single `selection` slice in the store (`pickedId`) and a small `links.js` that subscribes to store changes and fires these cross-updates, so tools never call each other directly.

---

## 7. First-run tour

Three coach marks, shown once after Start (setting in Help and access):

1. Points at the stage: "This is you. Drag a coloured ball to move a sound around your head."
2. Points at the rail: "Five tools: each one changes the sound you picked or the room."
3. Points at Watch: "Press F to sit back and watch the room move to the music."

Skippable with Esc; never shown during a study run.

---

## 8. Icons

Inline stroke SVG, 24 px grid, 2 px stroke, round caps, `currentColor`, one file `src/ui/icons.js` exporting `icon(name)` → SVG element with `aria-hidden="true"`. No icon font, no new dependency.

Set: play, pause, prev, next, plus, sounds (three dots), move (circular arrow), mix (three faders), room (house), lights (pulse), watch (four corners), gear, help, record, headphones, speaker, mouse, hand, head, eye, eye-off, lock, search, back, close, check, loop, speed.

Interaction feel: active tool = filled blue tile; hover = lighter tile; press = 0.96 scale (spring ease already in CSS); toggles slide; choice cards show a check badge. All transitions ≤ 250 ms and off with reduced motion.

---

## 9. Phases (one commit each)

| Phase | Work | Done when |
|---|---|---|
| **U0 Groundwork** (½ day) | `icons.js`; store `selection` slice; `links.js` skeleton; layout grid CSS for rail + panel + stage + card. | Builds, looks unchanged, tests pass. |
| **U1 Top bar** (½ day) | Track pill, status chips, Watch button, Setup/Help icons. Segments removed from the bar (keys still work). | All old ids still bound; chips reflect state. |
| **U2 Tool rail and panels** (1½ days) | Rail + five panels; move content from right panel, Motion, Mixer (short form), Room, Visuals tabs and Deck sensitivity/spin. | Every control reachable; no duplicates. |
| **U3 Picked-sound card** (½ day) | Card replaces right panel; mute/solo/orbit added; Focused/All switch removed. | Picking anywhere updates the card. |
| **U4 Watch mode** (1 day) | Fullscreen + fallback, island, meters, auto-hide, `F`/`Esc`/double-click, `I` = Watch + head. | Works in Chrome, Firefox, Safari; never drops to 2D. |
| **U5 Setup** (1 day) | Four cards, choice buttons, search, `?study` gate; old drawer tabs removed. | Every old setting has a home (checklist in NOTES.md). |
| **U6 Connections** (1 day) | `links.js` rules from §6, visible cues. | Each row of §6 checked by hand; pure parts tested. |
| **U7 Tour, help, polish** (½ day) | Coach marks, Help rewritten around the five tools, contrast test extended to new colours. | `tests/contrast.test.js` passes. |
| **U8 Docs** | README, TESTING (new manual checks), NOTES. | — |

About 6–7 days in total. U1 and U4 are independent and give the quickest visible wins.

---

## 10. Tests to add

- `links.test.js`: each connection rule (pure: given state change → expected follow-up changes).
- `setupSearch.test.js`: search index finds every setting by its plain name and old name.
- `watchMode.test.js`: auto-hide timer (pure), key handling map.
- Extend `contrast.test.js` with the new surface colours and the chip/rail states.

---

## 11. Risks

| Risk | Plan |
|---|---|
| Fullscreen refused (embedded, iOS). | Fallback: hide chrome in-window; same island. |
| Muscle memory of current users. | All keys stay; Help gets a "Where did it go?" table (old tab → new home). |
| Narrow windows (< 1100 px). | Panel overlays the stage instead of pushing it; card collapses to a chip that opens as a sheet. |
| Study comparability. | Study condition still locks the same features; the audio path is unchanged by this plan (UI only). |
