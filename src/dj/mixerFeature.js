// The Mixer page (DJ_PLAN.md D7): master EQ and effects, a channel strip per sound, tempo and hot cues, saved mixes.
// The sound itself is made by audio/masterFx.js and each source's channel stage; this is the controls and the glue.
import { CONFIG } from '../config.js';
import { h, slider, toggle, chips, field, fold, button } from '../ui/dom.js';
import { fmt } from '../ui/format.js';
import { ECHO_BEATS, defaults, loadMixes, saveMixes, mixSubset } from '../state/djSettings.js';
import { formatTime } from '../audio/transport.js';
import { tapTempo, beatJumpTo, cueAction } from '../audio/mixMath.js';
import { analyseDue } from '../perf/frameBudget.js';
import { MIX_PRESETS, mixPreset, matchPreset } from './mixPresets.js';

const dB = fmt.db;
const pct = fmt.pct;
// bipolar filter: centre = off, left = low-pass, right = high-pass. "LP 40%" says which filter and how far.
const fmtFilter = (v) => (Math.abs(v) < 0.02 ? 'Off' : v < 0 ? `LP ${Math.round(-v * 100)}%` : `HP ${Math.round(v * 100)}%`);

/** Tags a control that makes no sense for a live tab; main.js greys every tagged control while one is connected. */
const liveOff = (el) => { el.dataset.liveOff = ''; return el; };

export function mixerFeature() {
  let dj;
  let engine;
  const ctl = {};
  const chan = new Map(); // sound id → { mute, solo, vol } (not saved: a new track starts with a clean desk)
  const taps = [];
  let stripKey = '';
  let lastApplied = '';
  let mixes = [];
  let peak = 0;
  let meterBuf = null;
  let meterAt = -Infinity;
  let meterTf = '';
  let meterP = 0;
  let meterT = 0;

  const trackName = () => engine.tracks?.[dj.store.state.trackIndex]?.name ?? '';
  const bpm = () => dj.active.mixer.bpm || engine.tracks?.[dj.store.state.trackIndex]?.bpm || 0;
  const mset = (patch) => dj.set({ mixer: patch });
  const locked = () => dj.locked;

  /** Sends the settings to the audio, but only when something changed (the speed and tempo matter for the echo). */
  function apply(force = false) {
    const m = dj.active.mixer;
    const key = `${JSON.stringify(m)}|${engine.speed}|${bpm()}`;
    if (!force && key === lastApplied) return;
    lastApplied = key;
    engine.applyMixer(m, bpm());
  }

  function applyChannels() {
    const anySolo = !locked() && [...chan.values()].some((c) => c.solo);
    for (const id of engine.sources.keys()) {
      const c = locked() ? null : chan.get(id);
      const muted = !!c?.mute || (anySolo && !c?.solo);
      engine.setChannel(id, { gain: c?.vol ?? 1, muted });
    }
  }

  function kill(band) {
    if (locked()) { paint(); return dj.ui.toast('The mixer is off during study runs', { warn: true, ms: 1500 }); }
    const on = !dj.settings.mixer.kill[band];
    mset({ kill: { [band]: on } });
    dj.ui.toast(`${band[0].toUpperCase()}${band.slice(1)} ${on ? 'killed' : 'back'}`, { ms: 700, tip: on ? 'kill' : null });
  }

  function tap() {
    taps.push(performance.now());
    if (taps.length > 8) taps.shift();
    const v = tapTempo(taps);
    if (v >= 30 && v <= 300) mset({ bpm: v });
  }

  function jumpBeats(n) {
    if (locked()) return dj.ui.toast('The deck is locked during study runs', { warn: true, ms: 1500 });
    if (!(bpm() > 0)) return dj.ui.toast('Tap the tempo first', { warn: true, ms: 1600 });
    engine.seek(beatJumpTo(engine.position(), n, bpm(), engine.speed, engine.duration));
  }

  function cue(slot, clear = false) {
    if (locked()) return dj.ui.toast('The deck is locked during study runs', { warn: true, ms: 1500 });
    const name = trackName();
    if (!name) return;
    const list = [...(dj.settings.mixer.cues[name] ?? [null, null, null, null])];
    if (clear) { list[slot] = null; return mset({ cues: { [name]: list } }); }
    const a = cueAction(list, slot);
    if (a.jump != null) engine.seek(a.jump);
    else {
      list[slot] = Math.round(engine.position() * 100) / 100;
      mset({ cues: { [name]: list } });
      dj.ui.toast(`Cue ${slot + 1} · ${formatTime(list[slot])}`, { ms: 1000 });
    }
  }

  /**
   * Keeps one mute / solo entry per source of the current track. The strips themselves are drawn in the left column
   * (ui.js) and read `channel(id)`; this used to draw a second set of strips inside the Mix tab (a duplicate).
   * The per-channel volume stays at 100%: the source's own Level (Source tab) is the one level control.
   */
  function buildStrips() {
    const st = dj.store.state;
    const key = st.sources.map((s) => `${s.id}:${s.name}`).join('|');
    if (key === stripKey) return;
    stripKey = key;
    for (const s of st.sources) if (!chan.has(s.id)) chan.set(s.id, { mute: false, solo: false, vol: 1 });
    applyChannels();
  }

  function paintCues() {
    const list = dj.settings.mixer.cues[trackName()] ?? [];
    ctl.cues.forEach((b, i) => {
      const v = list[i];
      b.textContent = v != null ? `${i + 1} ${formatTime(v)}` : `${i + 1}`;
      b.classList.toggle('set', v != null);
      b.title = v != null ? `Jump to cue ${i + 1} · Shift+click or right-click clears` : `Set cue ${i + 1} here`;
    });
  }

  function paintMixes() {
    ctl.mixList.textContent = '';
    if (!mixes.length) ctl.mixList.append(h('p', { class: 'block-note', text: 'None saved.' }));
    mixes.forEach((m, i) => {
      ctl.mixList.append(h('div', { class: 'field' },
        h('span', { class: 'field-label', text: m.name }),
        h('span', { class: 'row' },
          button({ label: 'Load', onClick: () => { dj.set(m.settings); dj.ui.toast(`Loaded ${m.name}`, { ms: 1000 }); } }),
          button({ label: 'Delete', onClick: () => { mixes.splice(i, 1); saveMixes(mixes); paintMixes(); } }))));
    });
  }

  function paint() {
    const m = dj.settings.mixer;
    ctl.low.set(m.low); ctl.mid.set(m.mid); ctl.high.set(m.high);
    for (const b of ['low', 'mid', 'high']) {
      ctl.kill[b].set(m.kill[b]);
    }
    ctl.filter.set(m.filter); ctl.res.set(m.res);
    ctl.echoMix.set(m.echoMix); ctl.echoBeats.set(m.echoBeats); ctl.echoFb.set(m.echoFb); ctl.echoMs.set(m.echoMs);
    ctl.echoMs.el.hidden = bpm() > 0;
    ctl.flangMix.set(m.flangMix); ctl.flangRate.set(m.flangRate); ctl.flangDepth.set(m.flangDepth);
    ctl.echoMore.hidden = !(m.echoMix > 0);
    ctl.flangMore.hidden = !(m.flangMix > 0);
    ctl.width.set(m.width);
    ctl.presets.set(matchPreset(m)); // lit while the mixer still matches it; a turned knob makes it a custom mix
    ctl.bpm.textContent = bpm() > 0 ? `${(Math.round(bpm() * 10) / 10).toFixed(1)} BPM${m.bpm ? ' · tap' : ''}` : '— BPM';
    paintCues();
  }

  return {
    id: 'mixer',
    kill,
    /** The mute / solo state of one sound, for the picked-sound card. */
    channel: (id) => chan.get(id) ?? { mute: false, solo: false, vol: 1 },
    /** Every mute and solo off (part of "Original sound"). */
    clearChannels() { chan.clear(); stripKey = ''; applyChannels(); },
    /** Flips 'mute' or 'solo' for one source (the channel strips repaint from channel() each frame). */
    toggleChannel(id, key) {
      if (locked()) return dj.ui.toast('The mixer is off during study runs', { warn: true, ms: 1500 });
      const c = chan.get(id);
      if (!c) return;
      c[key] = !c[key];
      applyChannels();
    },

    init(d) {
      dj = d;
      engine = d.engine;
      const sl = (key, label, min, max, step, def, fmt, title) =>
        slider({ label, min, max, step, value: def, reset: def, fmt, title, onInput: (v) => mset({ [key]: v }) });
      const D = defaults().mixer;

      ctl.low = sl('low', 'Low', -24, 6, 0.5, D.low, dB, 'Shelf below 250 Hz');
      ctl.mid = sl('mid', 'Mid', -24, 6, 0.5, D.mid, dB, 'Peak at 1 kHz');
      ctl.high = sl('high', 'High', -24, 6, 0.5, D.high, dB, 'Shelf above 3 kHz');
      ctl.kill = {};
      const killRow = h('div', { class: 'kill-row' });
      ['low', 'mid', 'high'].forEach((b, i) => {
        ctl.kill[b] = toggle({ label: `Kill ${b}`, kbd: `⇧${i + 1}`, title: `Mute the ${b} band  Shift+${i + 1}`, onChange: () => kill(b) });
        killRow.append(ctl.kill[b].el);
      });
      ctl.meter = h('i');
      ctl.filter = sl('filter', 'Filter', -1, 1, 0.01, 0, fmtFilter, 'Left: low-pass. Right: high-pass. Double-click: off.');
      ctl.res = sl('res', 'Resonance', 0.5, 12, 0.1, D.res, (v) => `Q ${v.toFixed(1)}`, 'Peak at the cutoff');
      ctl.echoMix = sl('echoMix', 'Mix', 0, 1, 0.01, 0, pct, 'Echo level');
      ctl.echoBeats = chips({ label: 'Echo time in beats', options: ECHO_BEATS.map((id) => ({ id, label: id })), value: D.echoBeats, onChange: (id) => mset({ echoBeats: id }) });
      ctl.echoFb = sl('echoFb', 'Feedback', 0, 0.9, 0.01, D.echoFb, pct, 'How long the echo repeats');
      ctl.echoMs = sl('echoMs', 'Time', 50, 1500, 10, D.echoMs, fmt.ms, 'Used while the tempo is unknown');
      ctl.flangMix = sl('flangMix', 'Mix', 0, 1, 0.01, 0, pct, 'Flanger level');
      ctl.flangRate = sl('flangRate', 'Rate', 0.05, 5, 0.05, D.flangRate, (v) => `${v.toFixed(2)} Hz`);
      ctl.flangDepth = sl('flangDepth', 'Depth', 0, 1, 0.01, D.flangDepth, pct);
      ctl.presets = chips({
        label: 'Mix presets',
        cls: 'mix-presets',
        options: MIX_PRESETS.map((p) => ({ id: p.id, label: p.label, title: p.title })),
        value: null,
        onChange: (id) => {
          if (locked()) { paint(); return dj.ui.toast('The mixer is off during study runs', { warn: true, ms: 1500 }); }
          mset(mixPreset(id));
          dj.ui.toast(`Mix: ${MIX_PRESETS.find((p) => p.id === id).label}`, { ms: 900 });
        },
      });
      ctl.width = sl('width', 'Width', 0, 1.5, 0.01, 1, (v) => (v < 0.02 ? 'Mono' : pct(v)), '0% mono · 100% as recorded · above: wider');

            ctl.bpm = h('output', { class: 'readout', text: '' });
      ctl.cues = [0, 1, 2, 3].map((i) => {
        const b = h('button', { class: 'btn cue', type: 'button', text: `${i + 1}` });
        b.addEventListener('click', (e) => cue(i, e.shiftKey));
        b.addEventListener('contextmenu', (e) => { e.preventDefault(); cue(i, true); });
        return b;
      });
      ctl.mixName = h('input', { type: 'text', maxlength: '24', placeholder: 'Mix name', 'aria-label': 'Mix name', class: 'select' });
      ctl.mixList = h('div', { class: 'mix-list' });
      mixes = loadMixes();

      // the fine-tuning of an effect only shows once the effect is in use
      ctl.echoMore = h('div', { class: 'tool-stack' }, field('Time · beats', ctl.echoBeats.el), ctl.echoMs.el, ctl.echoFb.el);
      ctl.flangMore = h('div', { class: 'tool-stack' }, ctl.flangRate.el, ctl.flangDepth.el);

      // Mix tab: a master meter on top, then one collapsible group per processor, in signal order.
      const page = dj.drawer.addPage('mixer', 'Mixer');
      const saveMix = () => {
        const name = ctl.mixName.value.trim().slice(0, 24);
        if (!name) return dj.ui.toast('Name the mix first', { warn: true, ms: 1500 });
        mixes = [{ name, settings: mixSubset(dj.settings) }, ...mixes.filter((m) => m.name !== name)].slice(0, 12);
        saveMixes(mixes);
        ctl.mixName.value = '';
        paintMixes();
      };
      page.append(
        h('div', { class: 'row original-row' }, button({
          label: '↺ Original sound',
          cls: 'original-btn',
          title: 'Turn every sound change off: mixer, speed, orbit, room echo, mutes, and each sound\'s tone and spot. You hear the tab (or track) as it really plays.',
          onClick: () => dj.actions.resetSound(),
        })),
        field('Presets', ctl.presets.el),
        h('div', { class: 'master-meter', title: 'Master peak' }, h('span', { class: 'field-label', text: 'Master' }), h('span', { class: 'meter', 'aria-hidden': 'true' }, ctl.meter)),
        fold('EQ', { key: 'mix.eq' }, ctl.low.el, ctl.mid.el, ctl.high.el, killRow).el,
        fold('Filter', { key: 'mix.filter' }, ctl.filter.el, ctl.res.el).el,
        fold('Echo', { key: 'mix.echo', open: false }, ctl.echoMix.el, ctl.echoMore).el,
        fold('Flanger', { key: 'mix.flanger', open: false }, ctl.flangMix.el, ctl.flangMore).el,
        fold('Stereo', { key: 'mix.stereo', open: false }, ctl.width.el).el,
        liveOff(fold('Tempo and cues', { key: 'mix.tempo', open: false },
          field('Tempo', h('span', { class: 'row' }, ctl.bpm, button({ label: 'Tap', title: 'Tap along with the beat', onClick: tap }), button({ label: 'Reset', onClick: () => { taps.length = 0; mset({ bpm: 0 }); } }))),
          field('Beat jump', h('span', { class: 'row' },
            ...[-4, -1, 1, 4].map((n) => button({ label: n > 0 ? `+${n}` : `−${-n}`, title: `${n > 0 ? 'Ahead' : 'Back'} ${Math.abs(n)} beat${Math.abs(n) > 1 ? 's' : ''}`, onClick: () => jumpBeats(n) })))),
          field('Hot cues', h('span', { class: 'row' }, ...ctl.cues))).el),
        fold('Saved mixes', { key: 'mix.saved', open: false },
          h('div', { class: 'row' }, ctl.mixName, button({ label: 'Save', onClick: saveMix })),
          ctl.mixList).el,
      );
      paintMixes();
      paint();
    },

    onSettings() { paint(); apply(); },
    onLock() { paint(); apply(true); applyChannels(); },
    onTrack() { chan.clear(); stripKey = ''; paint(); apply(true); },

    update() {
      const st = dj.store.state;
      if (st.sources.length) buildStrips();
      apply();
      if (ctl.meter.offsetParent === null) return; // its tool is folded away
      const an = engine.analysers.master;
      if (!an) return;
      meterBuf ??= new Float32Array(an.fftSize);
      const t = an.context.currentTime;
      if (analyseDue(t, meterAt, CONFIG.PERF.ANALYSE_HZ)) { // a fresh read at most ANALYSE_HZ times a second; between reads the last one holds
        meterAt = t;
        an.getFloatTimeDomainData(meterBuf);
        meterP = 0;
        for (let i = 0; i < meterBuf.length; i++) meterP = Math.max(meterP, Math.abs(meterBuf[i]));
      }
      const now = performance.now();
      const frames = meterT ? Math.min(6, (now - meterT) / (1000 / 60)) : 1; // fall-off of 0.9 per 60 fps frame, at any frame rate
      meterT = now;
      peak = meterP > peak ? meterP : Math.max(meterP, peak * 0.9 ** frames);
      const tf = `scaleX(${Math.min(1, peak).toFixed(3)})`;
      if (tf !== meterTf) { // style writes only on change
        meterTf = tf;
        ctl.meter.style.transform = tf;
        ctl.meter.parentElement.classList.toggle('hot', peak > 0.95);
      }
    },
  };
}
