import { sourceColor } from '../visuals/sourceColors.js';
import { CONFIG } from '../config.js';
import { PARAMS, PARAM_KEYS } from '../audio/params.js';
import { hydrateIcons, icon } from './icons.js';
import { listenChip, controlChip } from './links.js';
import { HELP, filterHelp } from './helpData.js';
import { isLiveCaptureSupported } from '../audio/liveCapture.js';
import { createCardGate } from './cardGate.js';
import { setVar, setClass, setText } from './changeOnly.js';
import { cameraUseLabel } from '../input/cameraStatus.js';
import { createTips } from './tips.js';

const $ = (id) => document.getElementById(id);

const POS_SLIDERS = [
  { key: 'az', label: 'Left/Right', min: -90, max: 90, step: 1, fmt: (v) => `${Math.round(v)}°` },
  { key: 'el', label: 'Height', min: -30, max: 45, step: 1, fmt: (v) => `${Math.round(v)}°` },
  { key: 'dist', label: 'Distance', min: 0.5, max: 5, step: 0.05, fmt: (v) => `${v.toFixed(1)} m` },
];

const CHIPS = ['g-grab', 'g-swipe', 'g-select', 'g-adjust', 'g-fist'];
const PARAM_CARD_HOLD_MS = 300; // keep the setting card up this long after the left hand drops out

/** Panel + HUD + toasts. Reads the store; calls back through `actions`. */
export function createUI({ store, actions }) {
  const els = {
    toasts: $('toasts'),
    hud: $('hud'),
    list: $('sourceList'),
    trackSelect: $('trackSelect'),
    btnPlay: $('btnPlay'),
    spatialSeg: $('spatialSeg'),
    outputSeg: $('outputSeg'),
    inputSeg: $('inputSeg'),
    pillInput: $('pillInput'),
    pillFps: $('pillFps'),
    pillSpatial: $('pillSpatial'),
    camCard: $('camCard'),
    camLabel: $('camLabel'),
    sliders: $('sliders'),
    paramCard: $('paramCard'),
    paramName: $('paramName'),
    paramVal: $('paramVal'),
    paramFill: $('paramFill'),
    paramSub: $('paramSub'),
    help: $('help'),
    dropzone: $('dropzone'),
    fileInput: $('fileInput'),
  };
  hydrateIcons(document);
  const tips = createTips({ storage: (() => { try { return localStorage; } catch { return null; } })() });
  const chips = Object.fromEntries(CHIPS.map((id) => [id, $(id)]));
  for (const id of ['g-select', 'g-adjust', 'g-fist']) chips[id]?.classList.add('left');

  // ---------- toasts and notification cards ----------
  // Quick status notes ("Paused", "+10 s") are small toasts at the top. Tips, and anything that asks the person
  // to do something, are notification cards in the bottom-right corner.
  const cardStack = document.createElement('div');
  cardStack.className = 'ncards';
  cardStack.setAttribute('role', 'status');
  cardStack.setAttribute('aria-live', 'polite');
  document.body.appendChild(cardStack);
  const MAX_CARDS = 3;
  // keys named in a message ("Press G", "J and K", "Esc") are drawn as keycaps
  const KEY_RE = /(?<![\w–-])(Esc|Delete|Space|[A-Z])(?![\w–-])|(?<=[\s(])([+<>[\]])(?=[\s,).])/g;
  function withKeys(el, text) {
    let at = 0;
    for (const m of text.matchAll(KEY_RE)) {
      if (m.index > at) el.append(text.slice(at, m.index));
      const k = document.createElement('kbd');
      k.textContent = m[0];
      el.append(k);
      at = m.index + m[0].length;
    }
    if (at < text.length) el.append(text.slice(at));
  }

  /**
   * A notification card. `kind`: 'tip' | 'warn' | 'info'.
   * @param {{title:string, text:string, icon?:string, kind?:string, action?:{label:string,onClick:()=>void}|null, ms?:number}} c
   */
  function card({ title, text, icon: iconName = 'help', kind = 'info', action = null, ms = 8000 }) {
    const key = `${title}|${text}`;
    for (const c of cardStack.children) if (c.dataset.key === key && !c.classList.contains('out')) return; // dedupe
    const live = [...cardStack.children].filter((c) => !c.classList.contains('out'));
    if (live.length >= MAX_CARDS) live[0].dispatchEvent(new Event('ncard-close')); // the oldest makes room

    // a small window in the app's own style: file-name title bar, icon tile, title, text, optional button
    const el = document.createElement('div');
    el.className = `ncard ${kind}`;
    el.dataset.key = key;
    el.style.setProperty('--life', `${ms}ms`);
    const bar = document.createElement('div');
    bar.className = 'ncard-bar';
    const file = document.createElement('span');
    file.className = 'ncard-file';
    file.textContent = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')}.${{ tip: 'tip', warn: 'alert', hint: 'hint' }[kind] ?? 'msg'}`;
    const tag = document.createElement('span');
    tag.className = 'ncard-tag';
    tag.textContent = { tip: 'New', warn: 'Heads up', hint: 'Hint' }[kind] ?? 'Info';
    const x = document.createElement('button');
    x.type = 'button';
    x.className = 'ncard-x';
    x.setAttribute('aria-label', 'Close');
    x.appendChild(icon('close', 14));
    bar.append(file, tag, x);
    const main = document.createElement('div');
    main.className = 'ncard-main';
    const tile = document.createElement('span');
    tile.className = 'ncard-tile';
    tile.appendChild(icon(iconName, 22));
    const body = document.createElement('div');
    body.className = 'ncard-body';
    const h = document.createElement('div');
    h.className = 'ncard-title';
    h.textContent = title;
    const p = document.createElement('p');
    p.className = 'ncard-text';
    withKeys(p, text);
    body.append(h, p);
    main.append(tile, body);
    const timer = document.createElement('div');
    timer.className = 'ncard-timer';
    timer.appendChild(document.createElement('i'));

    let left = ms;
    let startedAt = performance.now();
    let t = null;
    const close = () => {
      if (el.classList.contains('out')) return;
      clearTimeout(t);
      el.classList.add('out');
      setTimeout(() => el.remove(), 380);
    };
    if (action) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ncard-btn';
      b.textContent = action.label;
      b.addEventListener('click', () => { close(); action.onClick(); });
      body.appendChild(b);
    }
    // hovering pauses the countdown, so a card never vanishes while it is being read
    el.addEventListener('pointerenter', () => {
      clearTimeout(t);
      left -= performance.now() - startedAt;
      el.classList.add('paused');
    });
    el.addEventListener('pointerleave', () => {
      startedAt = performance.now();
      el.classList.remove('paused');
      t = setTimeout(close, Math.max(1200, left));
    });
    el.addEventListener('ncard-close', close);
    x.addEventListener('click', close);
    el.append(bar, main, timer);
    cardStack.appendChild(el);
    t = setTimeout(close, ms);
  }

  /**
   * A message. Options:
   *  tip: a TIPS id: the first time, its card shows instead of `msg` (msg may be null; then nothing shows later).
   *  card: { title, icon }: show `msg` as a notification card instead of a small toast.
   *  action: { label, onClick }: a button (always a card; the button closes it).
   */
  function toast(msg, { warn = false, ms = 3200, tip = null, action = null, card: asCard = null } = {}) {
    const t = tip && !store.state.study?.running ? tips.take(tip) : null;
    if (t) return card({ ...t, kind: t.kind ?? 'tip', action, ms: Math.max(action ? 12000 : 7000, 3500 + t.text.length * 45) });
    if (!msg) return;
    if (asCard || action) {
      return card({
        title: asCard?.title ?? (warn ? 'Heads up' : 'Note'),
        icon: asCard?.icon ?? (warn ? 'help' : 'check'),
        text: msg,
        kind: warn ? 'warn' : 'info',
        action,
        ms: Math.max(ms, 6000),
      });
    }
    for (const el of els.toasts.children) if (el.textContent === msg) return; // dedupe
    const el = document.createElement('div');
    el.className = `toast${warn ? ' warn' : ''}`;
    el.textContent = msg;
    els.toasts.appendChild(el);
    setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => el.remove(), 320);
    }, ms);
  }

  // ---------- button ripple feedback ----------
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest?.('.btn');
    if (!b) return;
    const r = b.getBoundingClientRect();
    const size = Math.max(r.width, r.height);
    const span = document.createElement('span');
    span.className = 'ripple';
    span.style.cssText = `width:${size}px;height:${size}px;left:${e.clientX - r.left - size / 2}px;top:${e.clientY - r.top - size / 2}px`;
    b.appendChild(span);
    setTimeout(() => span.remove(), 650);
  });

  // ---------- segmented controls ----------
  function setSeg(seg, mode) {
    const btns = [...seg.querySelectorAll('.seg-btn')];
    const idx = Math.max(0, btns.findIndex((b) => b.dataset.mode === mode));
    seg.dataset.active = String(idx);
    btns.forEach((b, i) => b.classList.toggle('active', i === idx));
  }
  els.spatialSeg.addEventListener('click', (e) => {
    const b = e.target.closest('.seg-btn');
    if (b) actions.setSpatialMode(b.dataset.mode);
  });
  els.outputSeg.addEventListener('click', (e) => {
    const b = e.target.closest('.seg-btn');
    if (b) actions.setOutput(b.dataset.mode);
  });
  els.inputSeg.addEventListener('click', (e) => {
    const b = e.target.closest('.seg-btn');
    if (b) actions.setInputMode(b.dataset.mode);
  });
  $('detailSeg').addEventListener('click', (e) => {
    const b = e.target.closest('.seg-btn');
    if (b) actions.setDetail(b.dataset.mode);
  });
  $('qualitySeg').addEventListener('click', (e) => {
    const b = e.target.closest('.seg-btn');
    if (b) actions.setQuality(b.dataset.mode);
  });
  // research tools stay out of everyday users' way: they show with ?study, or while a study run is going
  const studyAsked = new URLSearchParams(location.search).has('study');
  function renderStudyTab(s) { $('tabStudy').hidden = !(studyAsked || s.study.running); }
  $('btnHelpKeys').addEventListener('click', () => showHelp(true));
  $('btnTour').addEventListener('click', () => { showSettings(false); actions.startTour(); });
  $('btnWatch').addEventListener('click', () => actions.toggleWatch());
  $('btnCloneSound').addEventListener('click', () => actions.cloneFocused());
  $('btnAddFile').addEventListener('click', () => els.fileInput.click());
  // ---------- listen to another browser tab (LIVE_AUDIO_PLAN.md) ----------
  $('liveBox').hidden = !isLiveCaptureSupported(); // Firefox and Safari can't share tab sound: no button at all
  $('btnListenTab').addEventListener('click', () => actions.startLive()); // straight to Chrome's tab picker: one click
  $('btnStopLive').addEventListener('click', () => actions.stopLive());
  // One-click connect: tabs found by the companion extension. A card offers the one that is playing.
  const dismissed = new Set();
  let promptTab = null;
  $('btnTabConnect').addEventListener('click', () => promptTab && actions.connectTab(promptTab.id));
  $('btnTabDismiss').addEventListener('click', () => { if (promptTab) dismissed.add(promptTab.id); renderMusicTabs(store.state); });
  $('tabList').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tab-id]');
    if (b) actions.connectTab(Number(b.dataset.tabId));
  });
  function renderMusicTabs(s) {
    const { tabs } = s.musicTabs;
    const list = $('tabList');
    list.hidden = !tabs.length || s.live.on;
    list.replaceChildren(...tabs.map((t) => {
      const row = document.createElement('div');
      row.className = `tab-row${t.playing ? ' playing' : ''}`;
      const name = document.createElement('span');
      name.className = 'tab-name';
      name.textContent = t.title;
      const small = document.createElement('small');
      small.textContent = `${t.serviceName}${t.playing ? ' · playing' : ''}`;
      name.appendChild(small);
      const dot = document.createElement('span');
      dot.className = 'tab-dot';
      const btn = document.createElement('button');
      btn.className = 'btn primary';
      btn.dataset.tabId = String(t.id);
      btn.textContent = 'Connect';
      row.append(dot, name, btn);
      return row;
    }));
    const st = $('liveStatus');
    st.hidden = s.live.on;
    st.textContent = s.musicTabs.stale ? 'Reload this page to reconnect the Tab Connector extension.'
      : !s.musicTabs.installed ? 'Tip: install the Tab Connector extension (extension/ folder) to see your Spotify and YouTube tabs here.'
      : tabs.length ? 'Click Connect, or click the extension icon on the tab itself.'
      : 'Tab Connector is on. Open Spotify or YouTube in another tab.';
    promptTab = s.live.on ? null : tabs.find((t) => t.playing && !dismissed.has(t.id)) ?? null;
    $('tabPrompt').hidden = !promptTab;
    if (promptTab) $('tabPromptText').textContent = `${promptTab.serviceName} is playing: ${promptTab.title}`;
  }
  $('btnLiveCta').addEventListener('click', () => (store.state.live.on ? actions.stopLive() : actions.startLive()));
  function renderLive(s) {
    const cta = $('btnLiveCta');
    cta.classList.toggle('on', s.live.on);
    $('ctaWord').textContent = s.live.on ? 'Live · Stop' : 'Play';
    cta.title = s.live.on ? 'Stop playing the tab here' : 'Play the music from your Spotify or YouTube tab here, in 3D';
    renderMusicTabs(s);
    const on = s.live.on;
    $('btnListenTab').hidden = on;
    $('liveOn').hidden = !on;
  }
  // ---------- head tracking (optional add-on) ----------
  const HEAD_TEXT = { off: 'Off', tracking: 'Tracking', holding: 'Looking for your face…', centring: 'Centring…', lost: 'Face lost' };
  $('tglHead').addEventListener('click', () => actions.toggleHead());
  $('btnHeadCentre').addEventListener('click', () => actions.recentreHead());
  $('btnIntro').addEventListener('click', () => actions.replayIntro());
  $('btnImmersive').addEventListener('click', () => actions.toggleImmersive());
  $('btnStory').addEventListener('click', () => actions.startStory());
  $('camSeg').addEventListener('click', (e) => {
    const b = e.target.closest('.seg-btn');
    if (b) actions.setInside(b.dataset.mode === 'inside');
  });
  $('worldSeg').addEventListener('click', (e) => {
    const b = e.target.closest('.seg-btn');
    if (b) actions.setWorld(b.dataset.mode);
  });
  $('roomAmount').addEventListener('input', (e) => actions.setRoom(Number(e.target.value)));
  $('tglAttention').addEventListener('click', () => actions.toggleAttention());
  function renderHead(h) {
    setSeg($('camSeg'), h.inside ? 'inside' : 'outside');
    $('tglHead').classList.toggle('on', h.enabled);
    $('tglHead').setAttribute('aria-pressed', String(h.enabled));
    $('btnHeadCentre').disabled = !h.enabled;
    $('tglAttention').disabled = !h.enabled;
    $('tglAttention').classList.toggle('on', h.enabled && h.attention);
    $('tglAttention').setAttribute('aria-pressed', String(h.enabled && h.attention));
    $('headStatus').dataset.state = h.status;
    $('immHud').dataset.state = h.status;
    $('headStatus').lastElementChild.textContent = h.enabled && h.simulate && h.status === 'tracking' ? 'Simulated (Q / E)' : HEAD_TEXT[h.status] ?? h.status;
  }
  // ---------- recording ----------
  $('btnRecord').addEventListener('click', () => actions.toggleRecord());
  $('recInd').addEventListener('click', () => actions.toggleRecord());
  $('recMic').addEventListener('change', (e) => {
    $('recMicGainRow').hidden = !e.target.checked;
  });
  $('recMicGain').addEventListener('input', (e) => {
    const v = Number(e.target.value);
    e.target.style.setProperty('--fill', `${(v / 2) * 100}%`);
    $('recMicOut').textContent = `${Math.round(v * 100)}%`;
    actions.setMicGain(v);
  });
  function renderRecording(r, studyRunning, supported, format, live = false) {
    const btn = $('btnRecord');
    btn.classList.toggle('on', r.phase !== 'idle');
    $('btnRecordText').textContent = { idle: 'Record', picking: "Pick 'This tab'…", countdown: 'Cancel', recording: 'Stop recording' }[r.phase];
    btn.disabled = (studyRunning && r.phase === 'idle') || !supported || r.phase === 'picking' || (live && r.phase === 'idle');
    btn.title = !supported
      ? 'This browser can\'t record the tab'
      : live ? 'Recording is off while you listen to a tab'
      : studyRunning ? 'Recording is off during study runs' : 'Record the tab with the app\'s own 3D audio (R)';
    $('recFormat').textContent = format ? `${format} · R` : 'R';
    $('recMic').disabled = r.phase !== 'idle';
    $('recCount').hidden = r.phase !== 'countdown';
    if (r.phase === 'countdown') $('recCountNum').textContent = String(r.count);
    $('recInd').hidden = r.phase !== 'recording';
    if (r.phase === 'recording') $('recTime').textContent = r.time;
  }
  $('btnSwapA').addEventListener('click', () => actions.swapView());
  $('btnSwapB').addEventListener('click', () => actions.swapView());
  els.btnPlay.addEventListener('click', () => actions.togglePlay());
  els.trackSelect.addEventListener('change', () => actions.setTrack(Number(els.trackSelect.value)));
  $('btnPrev').addEventListener('click', () => actions.changeTrack(-1));
  $('btnNext').addEventListener('click', () => actions.changeTrack(1));

  // ---------- upload / drag & drop ----------
  $('btnUpload').addEventListener('click', () => els.fileInput.click());
  els.fileInput.addEventListener('change', () => {
    const f = els.fileInput.files?.[0];
    if (f) actions.upload(f);
    els.fileInput.value = '';
  });
  let dragDepth = 0;
  window.addEventListener('dragenter', (e) => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    dragDepth++;
    els.dropzone.classList.add('on');
  });
  window.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) els.dropzone.classList.remove('on');
  });
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    dragDepth = 0;
    els.dropzone.classList.remove('on');
    const f = e.dataTransfer?.files?.[0];
    if (f && store.state.started) actions.upload(f);
  });

  // ---------- calibration ----------
  $('btnCalibrate').addEventListener('click', () => actions.startCalibration());
  $('btnCalibReset').addEventListener('click', () => actions.resetCalibration());
  $('calibCancel').addEventListener('click', () => actions.cancelCalibration());
  const calibEls = { card: $('calib'), ring: $('calibRing'), step: $('calibStep'), prompt: $('calibPrompt'), note: $('calibNote'), dots: $('calibDots') };
  calibEls.dots.innerHTML = '<i></i><i></i><i></i><i></i><i></i><i></i>';
  function showCalibration(s) {
    calibEls.card.hidden = !s.active;
    if (!s.active) return;
    calibEls.step.textContent = `${Math.min(s.step + 1, s.total)}/${s.total}`;
    if (calibEls.prompt.textContent !== s.prompt) calibEls.prompt.textContent = s.prompt;
    calibEls.note.textContent = s.note;
    calibEls.note.classList.toggle('ok', s.note.includes('✓'));
    calibEls.ring.classList.toggle('ok', s.note.includes('✓'));
    calibEls.ring.style.setProperty('--p', s.progress.toFixed(2));
    [...calibEls.dots.children].forEach((d, i) => {
      d.classList.toggle('done', i < s.step);
      d.classList.toggle('now', i === s.step);
    });
  }
  function setCalibState(text) {
    $('calibState').textContent = text;
  }

  // ---------- help overlay ----------
  const helpList = $('helpList');
  const helpSearch = $('helpSearch');
  function renderHelp(query = '') {
    const secs = filterHelp(HELP, query);
    const searching = query.trim() !== '';
    helpList.innerHTML = secs.length
      ? secs.map((sec) => `<section class="help-sec"><h3>${sec.title}</h3>${sec.items.map((it) => (it.key
        ? `<div class="help-row"><span>${it.q}</span><span class="help-keys">${it.a}</span></div>`
        : `<details class="help-q"${searching ? ' open' : ''}><summary>${it.q}</summary><div class="help-a">${it.a}</div></details>`)).join('')}</section>`).join('')
      : '<p class="help-none">No answer for that yet. Try a different word, like <b>move</b>, <b>bass</b> or <b>record</b>.</p>';
  }
  function showHelp(on = els.help.hidden) {
    els.help.hidden = !on;
    if (on) {
      helpSearch.value = '';
      renderHelp();
      helpList.scrollTop = 0;
      helpSearch.focus();
    }
  }
  helpSearch.addEventListener('input', () => { renderHelp(helpSearch.value); helpList.scrollTop = 0; });
  $('btnHelp').addEventListener('click', () => showHelp(true));
  $('helpClose').addEventListener('click', () => showHelp(false));
  els.help.addEventListener('click', (e) => e.target === els.help && showHelp(false));
  window.addEventListener('keydown', (e) => e.key === 'Escape' && showHelp(false));

  // ---------- settings drawer ----------
  const drawer = $('drawer');
  const tabs = [...drawer.querySelectorAll('.dr-tab')];
  function showSettingsTab(name) {
    tabs.forEach((t) => {
      const on = t.dataset.tab === name;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', String(on));
    });
    drawer.querySelectorAll('.dr-sec').forEach((s) => (s.hidden = s.dataset.tab !== name));
  }
  // Setup is a flyout like Tone: pointing at its bubble opens it, it stays while the pointer is on the bubble or the panel,
  // and closes shortly after the pointer leaves. A click (or the comma key) pins it open.
  const appEl = $('app');
  const setupBtn = $('btnSettings');
  let setupPinned = false;
  let setupTimer = 0;
  function showSettings(on = drawer.hidden, tab, { focus = true, pin = true } = {}) {
    drawer.hidden = !on;
    setupPinned = on && pin;
    appEl.classList.toggle('setup-open', on);
    setupBtn.setAttribute('aria-expanded', String(on));
    setupBtn.classList.toggle('on', on);
    if (on) document.dispatchEvent(new CustomEvent('flyout-open', { detail: 'setup' })); // the Tone panel steps aside
    if (tab) showSettingsTab(tab);
    if (focus) {
      if (on) (tab ? tabs.find((t) => t.dataset.tab === tab) : drawer.querySelector('.dr-tab.active'))?.focus();
      else setupBtn.focus();
    }
  }
  const setupMouse = (fn) => (e) => { if (e.pointerType !== 'touch') fn(e); };
  const setupLater = () => {
    clearTimeout(setupTimer);
    setupTimer = setTimeout(() => { if (!setupPinned && !drawer.hidden) showSettings(false, undefined, { focus: false }); }, 220);
  };
  for (const el of [setupBtn, drawer]) {
    el.addEventListener('pointerenter', setupMouse(() => { clearTimeout(setupTimer); if (drawer.hidden) showSettings(true, undefined, { focus: false, pin: false }); }));
    el.addEventListener('pointerleave', setupMouse((e) => { if (e.buttons === 0) setupLater(); })); // not while dragging a control
  }
  document.addEventListener('pointerup', setupMouse(() => {
    if (!drawer.hidden && !setupPinned && !setupBtn.matches(':hover') && !drawer.matches(':hover')) setupLater();
  }));
  document.addEventListener('flyout-open', (e) => { if (e.detail !== 'setup' && !drawer.hidden) showSettings(false, undefined, { focus: false }); });
  tabs.forEach((t) => t.addEventListener('click', () => showSettingsTab(t.dataset.tab)));
  setupBtn.addEventListener('click', () => (!drawer.hidden && setupPinned ? showSettings(false) : showSettings(true)));
  $('drawerClose').addEventListener('click', () => showSettings(false));
  window.addEventListener('keydown', (e) => e.key === 'Escape' && !drawer.hidden && els.help.hidden && showSettings(false)); // help closes first if both are open

  // ---------- pills ----------
  function pop(el) {
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
    setTimeout(() => el.classList.remove('pop'), 350);
  }

  // ---------- sliders (two-way synced with gestures) ----------
  const sliderRows = new Map();
  let dragging = null;
  function buildSliders() {
    els.sliders.textContent = '';
    const defs = [
      ...POS_SLIDERS.map((d) => ({ ...d, kind: 'pos' })),
      ...PARAM_KEYS.map((k) => ({ key: k, label: PARAMS[k].label, min: PARAMS[k].min, max: PARAMS[k].max, step: PARAMS[k].step, fmt: PARAMS[k].format, kind: 'param' })),
    ];
    defs.forEach((d, i) => {
      const row = document.createElement('div');
      row.className = `sl${i === POS_SLIDERS.length ? ' sep' : ''}`;
      row.dataset.key = d.key;
      if (d.key === 'pitch') row.dataset.liveOff = ''; // a live tab can't be retuned
      row.innerHTML = `<label for="sl-${d.key}">${d.label}</label><input id="sl-${d.key}" type="range" min="${d.min}" max="${d.max}" step="${d.step}"><output></output>`;
      const input = row.querySelector('input');
      const out = row.querySelector('output');
      input.addEventListener('pointerdown', () => { dragging = d.key; actions.sliderStart?.(); });
      window.addEventListener('pointerup', () => { dragging = null; });
      input.addEventListener('input', () => {
        const v = Number(input.value);
        if (d.kind === 'pos') actions.setPosition(store.state.focusedSourceId, { [d.key]: v });
        else actions.setParam(d.key, v);
      });
      input.addEventListener('dblclick', () => d.kind === 'param' && actions.resetParam(d.key));
      if (d.kind === 'param' && PARAMS[d.key].fingers) {
        row.querySelector('label').addEventListener('click', () => actions.selectParam(d.key));
      }
      els.sliders.appendChild(row);
      sliderRows.set(d.key, { row, input, out, d, last: NaN });
    });
  }
  buildSliders();

  // ---------- sources list ----------
  let listKey = '';
  const rows = new Map();
  function renderSources() {
    const { sources } = store.state;
    const key = sources.map((s) => `${s.id}:${s.name}`).join(',');
    if (key === listKey) return;
    listKey = key;
    els.list.textContent = '';
    rows.clear();
    sources.forEach((s, i) => {
      const li = document.createElement('li');
      li.className = 'source';
      li.dataset.id = s.id;
      li.style.setProperty('--c', sourceColor(s.id));
      li.style.setProperty('--i', i);
      li.tabIndex = 0;
      li.setAttribute('role', 'button');
      li.innerHTML = '<span class="swatch"></span><span class="name"></span><span class="tag">grabbed</span><span class="pos"></span><span class="meter"></span>';
      li.querySelector('.name').textContent = s.name;
      const focus = () => actions.focus(s.id);
      li.addEventListener('click', focus);
      li.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), focus()));
      els.list.appendChild(li);
      rows.set(s.id, { li, pos: li.querySelector('.pos'), last: '' });
    });
  }

  function renderTracks() {
    const { tracks, trackIndex } = store.state;
    els.trackSelect.textContent = '';
    tracks.forEach((t, i) => els.trackSelect.add(new Option(t.name, String(i), false, i === trackIndex)));
  }

  // ---------- reactive bits ----------
  let prevSpatial = store.state.spatialMode;
  let prevParam = store.state.selectedParam;
  store.subscribe((s, patch) => {
    if ('sources' in patch) renderSources();
    if ('tracks' in patch || 'trackIndex' in patch) renderTracks();
    if ('outputMode' in patch) setSeg(els.outputSeg, s.outputMode);
    if ('spatialMode' in patch) {
      setSeg(els.spatialSeg, s.spatialMode);
      els.pillSpatial.textContent = s.spatialMode === 'hrtf' ? '3D · HRTF' : 'Stereo';
      if (s.spatialMode !== prevSpatial) pop(els.pillSpatial);
      prevSpatial = s.spatialMode;
    }
    if ('inputMode' in patch) {
      setSeg(els.inputSeg, s.inputMode);
      els.pillInput.textContent = s.inputMode === 'camera' ? 'Camera' : 'Mouse';
      els.camLabel.textContent = cameraUseLabel({ inputMode: s.inputMode, headOn: !!s.head?.enabled });
      els.hud.dataset.input = s.inputMode; // the setting card only exists in camera mode
      pop(els.pillInput);
    }
    if ('head' in patch) {
      renderHead(s.head);
      els.camLabel.textContent = cameraUseLabel({ inputMode: s.inputMode, headOn: !!s.head?.enabled });
    }
    if ('live' in patch || 'musicTabs' in patch) renderLive(s);
    if ('study' in patch) renderStudyTab(s);
    if ('room' in patch) {
      $('roomAmount').value = String(s.room);
      $('roomAmount').style.setProperty('--fill', `${s.room * 100}%`);
      $('roomOut').textContent = s.room === 0 ? 'off' : `${Math.round(s.room * 100)}%`;
    }
    if ('playing' in patch) els.btnPlay.classList.toggle('paused', !s.playing);
    if ('view' in patch) $('main').dataset.view = s.view;
    if ('world' in patch) setSeg($('worldSeg'), s.world);
    if ('quality' in patch) {
      $('main').classList.toggle('low', s.quality === 'low');
      setSeg($('qualitySeg'), s.quality);
    }
    if ('detail' in patch) setSeg($('detailSeg'), s.detail);
    if ('selectedParam' in patch && s.selectedParam !== prevParam) {
      prevParam = s.selectedParam;
      els.paramCard.classList.remove('changed');
      void els.paramCard.offsetWidth;
      els.paramCard.classList.add('changed');
    }
  });

  function fire(chipId) {
    const c = chips[chipId];
    if (!c) return; // the gesture hints are no longer in the bottom bar
    c.classList.remove('fired');
    void c.offsetWidth;
    c.classList.add('fired');
  }

  // ---------- per-frame updates ----------
  const cardVisible = createCardGate(PARAM_CARD_HOLD_MS);
  let cardShown = false;
  renderLive(store.state);
  renderStudyTab(store.state);
  return {
    toast,
    /** Show every first-time tip again. */
    resetTips: () => tips.reset(),
    /** Was this tip / hint shown already (on this device)? */
    tipSeen: (id) => tips.has(id),
    setSeg,
    showHelp,
    showSettings,
    showCalibration,
    setCalibState,
    renderRecording,
    recordOptions: () => ({ withMic: $('recMic').checked, micGain: Number($('recMicGain').value) }),
    els,
    /** Called each animation frame (cheap, only writes on change). */
    frame(levels, tracking, { gests, now, flash, bump, leftHand = false }) {
      const st = store.state;
      const { sources, focusedSourceId, grabbedSourceId } = st;
      for (const s of sources) {
        const row = rows.get(s.id);
        if (!row) continue;
        setVar(row.li, '--lvl', (levels.get(s.id) ?? 0).toFixed(2));
        setClass(row.li, 'focused', s.id === focusedSourceId);
        setClass(row.li, 'grabbed', s.id === grabbedSourceId);
        const txt = `${Math.round(s.az)}° az · ${Math.round(s.el)}° el · ${s.dist.toFixed(1)} m`;
        if (txt !== row.last) {
          row.last = txt;
          row.pos.textContent = txt;
        }
      }
      const focused = sources.find((s) => s.id === focusedSourceId);
      setClass(els.camCard, 'tracking', tracking);

      // setting card: camera mode only, while a left hand is tracked (held briefly, see cardGate.js)
      const showCard = cardVisible(st.inputMode === 'camera', leftHand, now);
      if (showCard !== cardShown) {
        cardShown = showCard;
        els.paramCard.classList.toggle('off', !showCard);
      }

      // sliders mirror the focused source
      if (focused) {
        for (const [key, r] of sliderRows) {
          const v = r.d.kind === 'pos' ? focused[key] : focused.params[key];
          if (v !== r.last) {
            r.last = v;
            if (dragging !== key) r.input.value = String(v);
            r.input.style.setProperty('--fill', `${((v - r.d.min) / (r.d.max - r.d.min)) * 100}%`);
            r.out.textContent = r.d.fmt(v);
          }
          setClass(r.row, 'selected', r.d.kind === 'param' && key === st.selectedParam);
        }
      }

      // selected-parameter card
      const def = PARAMS[st.selectedParam];
      if (focused) {
        const v = focused.params[st.selectedParam];
        setText(els.paramName, def.label);
        setText(els.paramVal, def.format(v));
        const t = (v - def.min) / (def.max - def.min);
        setVar(els.paramFill, '--v', t.toFixed(3));
        setVar(els.paramFill.parentElement, '--d', `${((def.default - def.min) / (def.max - def.min)) * 100}%`);
      }
      setClass(els.paramCard, 'bump', now - bump.t < 250);

      // gesture chips: active state + hold progress
      const L = gests.left;
      const R = gests.right;
      const leftOpen = L.state === 'open';
      const set = (id, active, p = 0) => {
        if (!chips[id]) return;
        setClass(chips[id], 'active', active);
        setVar(chips[id], '--p', Math.min(1, Math.max(0, p)).toFixed(2));
      };
      set('g-grab', R.state === 'pinching');
      set('g-swipe', now - flash.swipe < 700);
      const selecting = leftOpen && L.count >= 1;
      set('g-select', selecting, L.holdMs / CONFIG.SELECT_HOLD_MS);
      set('g-adjust', L.state === 'pinching');
      const fisting = leftOpen && L.count === 0;
      set('g-fist', fisting, L.holdMs / CONFIG.FIST_HOLD_MS);
      for (const ev of gests.events) {
        if (ev.type === 'grabStart') fire('g-grab');
        else if (ev.type === 'swipe') fire('g-swipe');
        else if (ev.type === 'select') fire('g-select');
        else if (ev.type === 'adjustStart') fire('g-adjust');
        else if (ev.type === 'reset') fire('g-fist');
      }
      let sub = 'Left hand: hold up 1–5 fingers to switch';
      if (L.state === 'pinching') sub = 'Pinch + drag up / down to change';
      else if (selecting) {
        const key = PARAM_KEYS.find((k) => PARAMS[k].fingers === L.count);
        sub = key ? `${L.count} finger${L.count > 1 ? 's' : ''} → ${PARAMS[key].label}…` : sub;
      } else if (fisting) sub = 'Hold the fist to reset';
      setText(els.paramSub, sub);
    },
    setFps(fps) {
      setText(els.pillFps, `${Math.round(fps)} fps`);
      const cls = `pill ${fps >= 25 ? 'good' : fps > 0 ? 'bad' : ''}`;
      if (els.pillFps.className !== cls) els.pillFps.className = cls;
    },
  };
}
