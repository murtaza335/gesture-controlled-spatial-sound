# Plan: clearer, easier interface

Goal: a first-time user can start, play, move a sound and change a setting without reading anything. Rules: no new npm dependencies, keep every element `id` (the JS binds by id, so controls can move without logic changes), tunable numbers stay in `src/config.js`.

## 1. What is wrong today

| Problem | HCI principle |
|---|---|
| Control borders are 8% white; buttons barely look like buttons. | Affordance, visibility (WCAG 1.4.11 needs 3:1 for UI edges) |
| `.muted` text is dimmed to 70% opacity; many labels are 11–12 px. | Legibility (WCAG 1.4.3 needs 4.5:1; 1.4.4 readable size) |
| The view-swap button only appears on hover; icons have no text. | Recognition over recall, discoverability |
| One 300 px sidebar holds about 12 groups, from play/pause to study tools. | Hick's law, progressive disclosure |
| Everyday actions (play, track, 3D/stereo, camera/mouse, record) are scattered at different depths of that sidebar. | Consistency, grouping (Gestalt proximity), Fitts's law |
| Focus rings are thin; slider thumbs are 14 px. | Accessibility, target size (WCAG 2.5.8) |

## 2. New layout

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ ◉ Spatial Mixer │ ◀ Track ▶ [+] │ ▶/❚❚ │ 3D | Stereo │ Camera | Mouse │ ● Record │ ⚙ Settings │ ? │  ← toolbar: the everyday actions, always visible, labelled
├────────────────────────────────────────────────────┬─────────────────────────┤
│                                                    │ Sounds (pick one)       │
│            stage / 3D view                         │ Tone for the picked one │  ← slim mixer: only what you do while mixing
│                                                    │                         │
├────────────────────────────────────────────────────┴─────────────────────────┤
│ spectrum / waveform │ hint · gesture chips · status                          │
└──────────────────────────────────────────────────────────────────────────────┘
        ⚙ Settings opens a drawer: View · Head tracking · Accessibility · Calibration · Study
```

- **Toolbar** (full width): frequent, labelled, ≥40 px tall, grouped by purpose with dividers.
- **Mixer panel** (right): Sounds list and Tone sliders only, with a plain heading saying what is selected.
- **Settings drawer**: rarely used and advanced options, one section at a time (progressive disclosure). Opening it never hides the stage.
- **Bottom bar**: one clear instruction line, current gesture chips, and live status.

## 3. Contrast and size rules (checked by `tests/contrast.test.js`)

- Body text ≥ 4.5:1 on its background; muted text ≥ 4.5:1 (no opacity tricks); control edges and focus ring ≥ 3:1.
- Minimum text size 12 px, normal text 13–15 px; buttons ≥ 40 px tall; slider thumbs ≥ 20 px.

## 4. Steps (one commit each)

1. Plan + contrast foundation (tokens, buttons, sizes, focus, always-visible view swap, contrast test).
2. Top toolbar for everyday actions.
3. Slim mixer panel + Settings drawer.
4. Clearer guidance: hint line, gesture chips, status, empty states.
5. Quick-start help, tooltips with shortcut keys, keyboard and screen-reader polish.
6. Docs (README, TESTING, NOTES) and final checks.
