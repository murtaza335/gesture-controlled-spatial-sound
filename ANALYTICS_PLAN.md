# Plan: Usage analytics with PostHog

This plan adds **product analytics** with [PostHog](https://posthog.com). It lets us see how people actually use the app: how many of them reach the studio, turn on the camera, make a first gesture, try DJ mode or record a video, and where they drop off.

It follows the rules in [IMPLEMENTATION_PLAN.md §0](IMPLEMENTATION_PLAN.md): work phase by phase, run `npm run build` and `npm test` after each phase, keep tunable numbers in `src/config.js`, keep logic pure and unit-testable, and record decisions in `NOTES.md`.

> **One deliberate exception to §0.5 (no new dependencies):** this plan adds **`posthog-js`**, pinned to an exact version. Log the exception in `NOTES.md`.

---

## 0. Goals and non-goals

**We want to answer:**

1. **Funnel:** landing → studio → experience started → camera on → first gesture → *engaged* (≥ 2 min) → recorded / DJ'd.
2. **Which entry mode** people choose (hands, head, mouse), and how often the camera fails or is denied.
3. **Which features** get used: worlds, presets, DJ tools, live tab audio, story ("First Night"), tour, recording, head tracking, immersive and watch mode.
4. **Session depth:** session length, number of gestures, number of features touched.
5. **Problems:** camera, recording and tab-capture errors, plus browser and device mix (for example "Safari users never get past the camera").

**Not in scope:**

- **No** session replay, heatmaps or autocapture of clicks (see §2).
- **No** camera frames, audio, hand landmarks, file names, tab titles, URLs of the user's music, or anything typed.
- **No** user accounts. Every user is anonymous.
- **No** tracking during **study runs** (`store.state.study.running`), because study data has its own CSV logger and consent.

---

## 1. Architecture

```
 main.js / ui / dj features
        │  analytics.track('recording_saved', { reason, seconds })
        ▼
 src/analytics/analytics.js   ← the only module that imports posthog-js
   • no-op when disabled (no key, dev, opted out, DNT/GPC, study running)
   • allow-lists event names + property keys (pure, testable)
   • throttles / aggregates noisy events
        │
        ▼
 posthog-js ──→ /ingest/*  (same-origin, Vercel rewrite) ──→ PostHog Cloud (EU or US)
```

- **One wrapper module.** Every other file calls `analytics.track(name, props)` and never imports `posthog-js` directly. Swapping providers later, or turning analytics off, then means changing one file.
- **Pure core + thin adapter.** `src/analytics/events.js` holds the event catalogue, the property allow-list and the session aggregator as pure functions. `analytics.js` wires them to PostHog. Tests cover the pure part.
- **Lazy-load.** `posthog-js` is loaded with a dynamic `import()` after first paint, so it doesn't slow the landing page. Calls made before it loads are queued (max 50).
- **Reverse proxy.** Events go to `/ingest` on our own domain through a Vercel rewrite. Ad blockers often block `*.posthog.com`, and without the proxy a large share of a tech-savvy audience would go missing.

---

## 2. PostHog configuration (decisions)

| Setting | Value | Why |
|---|---|---|
| `api_host` | `/ingest` | Same-origin proxy (§3.3) |
| `ui_host` | `https://eu.posthog.com` (or `us`) | So toolbar links work |
| `person_profiles` | `'identified_only'` | We never identify anyone, so events stay anonymous and cheaper |
| `persistence` | `'localStorage'` | No cookies, so no cookie banner is needed for this |
| `autocapture` | `false` | Explicit events only, so the data stays clean and no accidental text is captured |
| `capture_pageview` | `true` | Landing page and studio page views |
| `capture_pageleave` | `true` | Gives time-on-page |
| `disable_session_recording` | `true` | The page shows a live camera feed, so replay is never allowed |
| `capture_exceptions` | `false` (Phase 4 decides) | Our own `app_error` event is safer |
| `respect_dnt` | `true` | Honour Do Not Track |
| `sanitize_properties` | strip `$current_url` query/hash | Avoids leaking anything in the URL |

**PostHog project settings (dashboard):**

- Turn on **"Discard client IP data"**.
- Pick the **EU cloud** if most users are in Europe. It is simpler for GDPR.
- Add the production domain to **Authorized URLs**.

---

## 3. Phase 1: Plumbing (no events yet except page views)

### 3.1 Install and environment

```bash
npm install --save-exact posthog-js
```

- Add `VITE_POSTHOG_KEY` and `VITE_POSTHOG_UI_HOST` in **Vercel → Project → Environment Variables** (Production and Preview).
- Add `.env.example` with the two names and empty values. Make sure `.env*.local` is in `.gitignore`.
- The project key is a *public* key. That is fine, but don't commit a real one anyway, so forks don't pollute our data.

### 3.2 `src/config.js`: new `ANALYTICS` block

```js
ANALYTICS: {
  ENABLED_IN_DEV: false,        // set true locally to test, or use ?analytics=debug
  QUEUE_MAX: 50,                // calls buffered before posthog-js loads
  ENGAGED_AFTER_S: 120,         // fires 'session_engaged' once
  HEARTBEAT_S: 60,              // 'session_heartbeat' while the tab is visible
  PARAM_THROTTLE_MS: 2000,      // per-param slider events
  OPT_OUT_KEY: 'gsam.analyticsOptOut',
},
```

### 3.3 Vercel reverse proxy: `vercel.json` (new file)

```json
{
  "rewrites": [
    { "source": "/ingest/static/:path*", "destination": "https://eu-assets.i.posthog.com/static/:path*" },
    { "source": "/ingest/:path*",        "destination": "https://eu.i.posthog.com/:path*" }
  ]
}
```

(Use `us-assets.i.posthog.com` / `us.i.posthog.com` for the US cloud.) Check that `/ingest/decide` returns 200 on a preview deploy.

### 3.4 `src/analytics/analytics.js`

Public API:

```js
analytics.init({ page: 'landing' | 'studio' })  // lazy-loads posthog-js
analytics.track(name, props?)                   // allow-listed, no-op when disabled
analytics.setSuper(props)                       // register() wrapper: entry_mode, input_mode, world …
analytics.optOut() / analytics.optIn() / analytics.isOptedOut()
analytics.flush()                               // on pagehide: sends the session summary
```

**Disabled (every call is a no-op) when any of these is true:**

- `import.meta.env.VITE_POSTHOG_KEY` is missing
- `import.meta.env.DEV && !CONFIG.ANALYTICS.ENABLED_IN_DEV && !?analytics=debug`
- `localStorage[OPT_OUT_KEY] === '1'`
- `navigator.doNotTrack === '1'` or `navigator.globalPrivacyControl === true`
- `store.state.study.running` (checked on every `track`, so a study run that starts mid-session stops tracking)

In `?analytics=debug`, call `posthog.debug()` and also `console.info` every event.

### 3.5 Wire into both pages

- **`index.html`** (landing): next to the existing Vercel `inject()` at line ~696, add `analytics.init({ page: 'landing' })`.
- **`src/main.js`** (studio): right after `inject()` at line 2, add `analytics.init({ page: 'studio' })`.
- **Keep Vercel Analytics** for now. It is free, and the two can be compared for a few weeks. Revisit in Phase 5.

**Acceptance:** On a preview deploy, PostHog *Activity* shows `$pageview` for `/` and `/studio.html` with no `$ip`. Nothing is sent with `?analytics=off`-style opt-out set, with DNT on, or in `npm run dev`. `npm run build` and `npm test` pass. `posthog-js` is in a separate chunk (check `dist/assets`).

---

## 4. Phase 2: Event catalogue

Names are `snake_case` with the object first and the past-tense verb last. Every property is listed. **Anything not in this table is dropped by the allow-list** (`events.js`), and a unit test enforces it.

### 4.1 Super properties (sent with every event, set via `setSuper`)

| Property | Values | Set when |
|---|---|---|
| `page` | `landing` / `studio` | `init` |
| `app_version` | `package.json` version (inject via Vite `define`) | `init` |
| `entry_mode` | `hands` / `head` / `mouse` (from `ENTRY_MODES`) | experience start |
| `input_mode` | `camera` / `mouse` | start + `setInputMode` |
| `world` | `lake` / `hall` / `dj` … | `applyWorld` |
| `view` | `stage` / `3d` | `swapView` |
| `quality` | `high` / `low` | `setQuality` |
| `has_extension` | bool | `tabBridge` callback |

PostHog adds browser, OS, device type, country and referrer by itself.

### 4.2 Events: where each one fires

| # | Event | Properties | Hook (file → spot) |
|---|---|---|---|
| **Landing** |||
| 1 | `cta_clicked` | `cta` (`hero` / `navbar` / `footer`…) | `index.html`: links to `studio.html` (`data-cta` attribute + one delegated listener) |
| **Start and setup** |||
| 2 | `experience_started` | `entry_mode`, `camera_requested` | `main.js` `start(useCamera)` after `store.set({ started: true })` (~L1064) |
| 3 | `camera_started` | `context` (`start` / `toolbar` / `offer`) | `start()` success path, `ensureCamera()` success (~L124) |
| 4 | `camera_failed` | `context`, `reason` (`denied` / `no_device` / `in_use` / `unsupported` / `other`, mapped from `err.code`/`err.name`, **never** the message) | `start()` catch (~L1053), `ensureCamera()` catch |
| 5 | `hand_tracker_failed` | `reason` | `createHandTracker` failure in `start()` |
| 6 | `first_gesture_detected` | `gesture`, `ms_since_start` | main loop at `recognizer.update` (~L1214): first non-empty result only |
| 7 | `calibration_started` / `calibration_completed` / `calibration_cancelled` / `calibration_reset` | none | `actions.startCalibration` / calibration done callback / `cancelCalibration` / `resetCalibration` |
| 8 | `tour_started` / `tour_completed` / `tour_skipped` | `step` (on skip) | `src/ui/tour.js` (add an `onEvent` callback, keeping the module pure) |
| **Music** |||
| 9 | `track_changed` | `track_kind` (`demo` / `live`), `track_index` (**demo only**) | `actions.setTrack` (~L321) |
| 10 | `live_audio_started` | `via` (`picker` / `extension`), `hear` | `beginLive` success (~L670) |
| 11 | `live_audio_failed` | `reason` (error name only) | `beginLive` catch |
| 12 | `live_audio_stopped` | `seconds` | `actions.stopLive` / `liveEnded` |
| **Places and presets** |||
| 13 | `world_changed` | `from`, `to` | `actions.applyWorld` (~L558) |
| 14 | `preset_applied` | `preset_id` | `actions.applyPreset` (~L537) |
| 15 | `room_changed` | `room` | `actions.setRoom` |
| 16 | `output_changed` | `mode` (`orbs` / `speakers`) | `actions.setOutput` |
| 17 | `spatial_mode_changed` | `mode` | `actions.setSpatialMode` |
| **DJ** |||
| 18 | `dj_tool_opened` | `tool` (`mixer` / `transport` / `spin` / `vis` / `room` / `legend`) | `actions.openTool`, `dj.openTab` |
| 19 | `dj_action_used` | `action` (`skip` / `nudge_speed` / `spin_toggle` / `kill_band` / `clone` / `remove`) | the matching `actions.*` one-liners (~L306–315) |
| 20 | `param_adjusted` | `param`, `via` (`gesture` / `slider` / `keyboard`) | `controller.setParam` path, **throttled per param** (`PARAM_THROTTLE_MS`). Never send the value. |
| **Story, modes and add-ons** |||
| 21 | `story_offered` / `story_started` / `story_completed` / `story_skipped` | `at_s` (on skip) | `storyOffer.ask()`, `actions.startStory`, story end callback, `actions.skipStory` |
| 22 | `head_tracking_toggled` | `on` | `actions.setHeadTracking` (~L345) |
| 23 | `immersive_toggled` / `watch_mode_toggled` | `on` | `actions.setImmersive` / `actions.setWatch` |
| 24 | `help_opened` / `settings_opened` | `tab` (settings) | `actions.showHelp(true)` / `actions.showSettings(true, tab)` |
| 25 | `keyboard_shortcut_used` | `key` (only the known shortcut ids from `keyboard.js`) | `installKeyboard` handler, throttled to one per key per session |
| **Recording** |||
| 26 | `recording_started` | `fallback` (stage-only), `with_mic` | `toggleRecord` after `recorder.start` resolves (~L180) |
| 27 | `recording_failed` | `reason` (`denied` / `error`) | `toggleRecord` catch |
| 28 | `recording_saved` | `reason` (`user` / `limit` / `error`), `seconds`, `format` | `recorder.onStop` (~L800), skipped when `reason === 'cancel'` |
| 29 | `recording_cancelled` | none | `onStop` with `cancel` |
| **Session** |||
| 30 | `session_engaged` | none | once, after `ENGAGED_AFTER_S` of *visible* time since `experience_started` |
| 31 | `session_summary` | `seconds_active`, `gesture_count`, `features_used` (array of names), `worlds_visited`, `tracks_played`, `max_sources` | `pagehide` / `visibilitychange: hidden`, sent with `transport: 'sendBeacon'` |
| 32 | `app_error` | `where` (fixed ids), `name` (error class) | `window` `error` + `unhandledrejection` listeners. **No message or stack** (they can contain URLs or tab titles). |

**Aggregation, not firehose:** gestures run at 30+ fps and slider drags fire continuously. They must **never** be one event per frame. The session aggregator in `events.js` counts them, and they leave the browser only in `first_gesture_detected` and `session_summary`. This keeps us well inside PostHog's free tier (1M events/month).

### 4.3 How hooks are added (pattern)

- **In `main.js` actions:** add one line at the success point, for example `analytics.track('preset_applied', { preset_id: id })`. No logic changes.
- **In pure modules** (`tour.js`, `storyRunner.js`, `recognizer.js`): **don't** import analytics. Pass an `onEvent` callback from `main.js` or read the existing return values, so the modules stay pure and their tests keep passing.
- **Study guard:** the wrapper itself checks `store.state.study.running`, so call sites don't need to.

**Acceptance:** with `?analytics=debug`, a scripted walkthrough (start in mouse mode → change world → apply preset → open mixer → record 5 s → close tab) produces exactly the expected events in the console and in PostHog. Starting a study task stops all events until it ends.

---

## 5. Phase 3: Privacy and consent UI

1. **Notice.** One line in the **Settings** panel and the landing footer: *"We count anonymous usage (which features are used, and errors) to improve the app. Camera video and audio never leave your device."* with a **"Share anonymous usage stats"** toggle that calls `analytics.optIn()` / `optOut()` and stores the choice in `OPT_OUT_KEY`.
2. **Keyboard / a11y:** the toggle is a real `<input type="checkbox">` with a label, reachable by Tab, and announced by `accessibility.js` like the other settings.
3. **`resetExperience`** must **not** clear the opt-out choice.
4. **Privacy section** in `README.md`: what is collected (link to §4.2), what is never collected, and how to opt out.
5. **Consent model:** anonymous, cookieless, IP discarded and DNT/GPC respected. That is generally fine without a banner, but if the app is promoted to EU users at scale, get a quick legal check. If a banner is needed, switch the default to `opt_out_capturing_by_default: true` and show a one-time prompt. The wrapper already supports it.

**Acceptance:** toggling off stops all network calls to `/ingest` (check the DevTools Network tab), and the choice survives reloads and "reset experience".

---

## 6. Phase 4: Tests

New `tests/analytics.test.js` (node environment, no `posthog-js` import):

- **Allow-list:** unknown event names are dropped, unknown property keys are stripped, and string values are capped at 64 chars.
- **No sensitive keys:** a list of banned keys (`message`, `stack`, `url`, `title`, `name`, `filename`, `value`, `landmarks`) can never pass, even if added to an event by mistake.
- **Disabled gate:** no key / opted out / DNT / GPC / study running → `track` returns `false` and the queue stays empty.
- **Throttle:** five `param_adjusted` calls for the same param within 2 s → 1 sent. A different param → sent.
- **Aggregator:** gesture counts, `features_used` dedupe, and engaged timer only counting visible time.
- **Queue:** calls before load are buffered up to `QUEUE_MAX`, then flushed in order.
- **Error mapping:** camera/recording errors map to the fixed `reason` set.

`npm test` must pass, and the existing tests must keep passing untouched.

---

## 7. Phase 5: PostHog dashboards (no code)

Create these in PostHog once data flows (about 1 week):

1. **Activation funnel:** `$pageview (landing)` → `cta_clicked` → `experience_started` → `camera_started` → `first_gesture_detected` → `session_engaged`. Break down by `$browser` and `entry_mode`.
2. **Feature adoption:** trends of `dj_tool_opened`, `preset_applied`, `world_changed`, `recording_saved`, `live_audio_started`, `story_completed`, as % of `experience_started`.
3. **Camera health:** `camera_failed` by `reason` × `$browser` × `$os`.
4. **Session depth:** `session_summary.seconds_active` distribution and the average `gesture_count`.
5. **Retention:** return visits (anonymous distinct id via localStorage) week over week.
6. **Errors:** `app_error`, `recording_failed` and `live_audio_failed` by `where` / `reason`.

Then decide whether to **remove Vercel Analytics** (one source of truth) and note it in `NOTES.md`.

---

## 8. Rollout checklist

- [ ] PostHog project created (EU/US decided), IP discarding on, authorized URL set
- [ ] `VITE_POSTHOG_KEY` set in Vercel (Production + Preview)
- [ ] `vercel.json` rewrite deployed, `/ingest` verified on a preview URL
- [ ] Phase 1 merged, page views visible
- [ ] Phase 2 merged, debug walkthrough matches §4.2
- [ ] Phase 3 merged, opt-out verified in the Network tab
- [ ] Phase 4 tests green
- [ ] One week of data, then Phase 5 dashboards built
- [ ] `NOTES.md`: dependency exception, EU/US choice, Vercel Analytics decision

---

## 9. Files touched (summary)

| File | Change |
|---|---|
| `package.json` | `posthog-js` (exact version) |
| `vercel.json` | **new**, `/ingest` rewrites |
| `.env.example` | **new**, `VITE_POSTHOG_KEY`, `VITE_POSTHOG_UI_HOST` |
| `src/config.js` | `ANALYTICS` block |
| `src/analytics/events.js` | **new**, pure catalogue, allow-list, throttle, aggregator |
| `src/analytics/analytics.js` | **new**, PostHog adapter, gating, lazy load, queue |
| `src/main.js` | `init` + about 30 one-line `track` calls at the hooks in §4.2 |
| `index.html` | `init`, `data-cta` attributes, CTA listener, footer notice |
| `src/ui/tour.js`, `src/story/storyRunner.js` | optional `onEvent` callback (no analytics import) |
| `src/ui/ui.js` (settings panel) | usage-stats toggle and notice |
| `tests/analytics.test.js` | **new** |
| `README.md`, `NOTES.md` | privacy section, decisions |
