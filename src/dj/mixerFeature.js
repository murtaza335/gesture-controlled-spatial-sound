// The Mixer page (DJ_PLAN.md D7): master EQ and effects, a channel strip per sound, tempo and hot cues, saved mixes.
// The sound itself is made by audio/masterFx.js and each source's channel stage; this is the controls and the glue.
import { h, slider, toggle, chips, group, button } from '../ui/dom.js';
import { ECHO_BEATS, defaults, loadMixes, saveMixes, mixSubset } from '../state/djSettings.js';
import { formatTime } from '../audio/transport.js';
import { tapTempo, beatJumpTo, cueAction } from '../audio/mixMath.js';

const dB = (v) => `${v > 0 ? '+' : ''}${v.toFixed(1)} dB`;
const pct = (v) => `${Math.round(v * 100)}%`;
const fmtFilter = (v) => (Math.abs(v) < 0.02 ? 'Off' : v < 0 ? `Darker ${Math.round(-v * 100)}%` : `Thinner ${Math.round(v * 100)}%`);

/** Tags a control that makes no sense for a live tab; main.js greys every tagged control while one is connected. */
const liveOff = (el) => { el.dataset.liveOff = ''; return el; };

export function mixerFeature() {
  let dj;
  let engine;
  const ctl = {};
  const chan = new Map(); // sound id → { mute, solo, vol } (not saved: a new track starts with a clean desk)
  const strips = new Map();
  const taps = [];
  let stripKey = '';
  let lastApplied = '';
  let mixes = [];
  let peak = 0;
  let meterBuf = null;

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
    dj.ui.toast(`${band[0].toUpperCase()}${band.slice(1)} ${on ? 'killed' : 'back'}`, { ms: 700 });
  }

  function tap() {
    taps.push(performance.now());
    if (taps.length > 8) taps.shift();
    const v = tapTempo(taps);
    if (v >= 30 && v <= 300) mset({ bpm: v });
  }

  function jumpBeats(n) {
    if (locked()) return dj.ui.toast('The deck is locked during study runs', { warn: true, ms: 1500 });
    if (!(bpm() > 0)) return dj.ui.toast('Tap the tempo first, so a beat has a length', { warn: true, ms: 1800 });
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
      dj.ui.toast(`Cue ${slot + 1} set at ${formatTime(list[slot])}`, { ms: 1000 });
    }
  }

  function buildStrips() {
    const st = dj.store.state;
    const key = st.sources.map((s) => `${s.id}:${s.name}`).join('|');
    if (key === stripKey) return;
    stripKey = key;
    ctl.strips.textContent = '';
    strips.clear();
    for (const s of st.sources) {
      const c = chan.get(s.id) ?? { mute: false, solo: false, vol: 1 };
      chan.set(s.id, c);
      const mute = h('button', { class: 'dj-chip strip-btn', type: 'button', 'aria-pressed': 'false', title: `Mute ${s.name}`, text: 'M' });
      const solo = h('button', { class: 'dj-chip strip-btn', type: 'button', 'aria-pressed': 'false', title: `Hear only ${s.name}`, text: 'S' });
      const vol = slider({ label: s.name, min: 0, max: 1.5, step: 0.01, value: c.vol, reset: 1, fmt: pct, title: `${s.name} volume (double-click for 100%)`, onInput: (v) => { c.vol = v; applyChannels(); } });
      const orbit = toggle({
        label: 'Orbits',
        on: dj.settings.spin.ids.includes(s.id) && dj.settings.spin.who === 'chosen',
        title: 'Include this sound in the orbit (chooses "Chosen" sounds in Motion)',
        onChange: (on) => {
          const ids = new Set(dj.settings.spin.who === 'chosen' ? dj.settings.spin.ids : []);
          if (on) ids.add(s.id); else ids.delete(s.id);
          dj.set({ spin: { who: 'chosen', ids: [...ids] } });
        },
      });
      const paint = () => {
        mute.setAttribute('aria-pressed', String(c.mute));
        solo.setAttribute('aria-pressed', String(c.solo));
        mute.classList.toggle('on', c.mute);
        solo.classList.toggle('on', c.solo);
      };
      mute.addEventListener('click', () => { c.mute = !c.mute; paint(); applyChannels(); });
      solo.addEventListener('click', () => { c.solo = !c.solo; paint(); applyChannels(); });
      paint();
      strips.set(s.id, { vol, orbit });
      ctl.strips.append(h('div', { class: 'strip' }, h('div', { class: 'strip-head' }, mute, solo, orbit.el), vol.el));
    }
    if (!st.sources.length) ctl.strips.append(h('p', { class: 'dj-note', text: 'Start a track to see its sounds here.' }));
    applyChannels();
  }

  function paintCues() {
    const list = dj.settings.mixer.cues[trackName()] ?? [];
    ctl.cues.forEach((b, i) => {
      const v = list[i];
      b.textContent = v != null ? `${i + 1} · ${formatTime(v)}` : `Set ${i + 1}`;
      b.classList.toggle('on', v != null);
      b.title = v != null ? `Jump to cue ${i + 1} (right-click or Shift+click to clear)` : `Store the current spot as cue ${i + 1}`;
    });
  }

  function paintMixes() {
    ctl.mixList.textContent = '';
    if (!mixes.length) ctl.mixList.append(h('p', { class: 'dj-note', text: 'No saved mixes yet.' }));
    mixes.forEach((m, i) => {
      ctl.mixList.append(h('div', { class: 'dj-grid' },
        h('span', { class: 'dj-label', text: m.name }),
        h('span', { class: 'dj-chips' },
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
    ctl.width.set(m.width);
    ctl.bpm.textContent = bpm() > 0 ? `${Math.round(bpm() * 10) / 10} BPM${m.bpm ? ' (tapped)' : ''}` : 'Tempo unknown';
    paintCues();
  }

  return {
    id: 'mixer',
    kill,
    /** The mute / solo state of one sound, for the picked-sound card. */
    channel: (id) => chan.get(id) ?? { mute: false, solo: false, vol: 1 },
    /** Flips 'mute' or 'solo' for one sound and repaints the mixer strips. */
    toggleChannel(id, key) {
      if (locked()) return dj.ui.toast('The mixer is off during study runs', { warn: true, ms: 1500 });
      const c = chan.get(id);
      if (!c) return;
      c[key] = !c[key];
      stripKey = '';
      buildStrips();
    },

    init(d) {
      dj = d;
      engine = d.engine;
      const sl = (key, label, min, max, step, def, fmt, title) =>
        slider({ label, min, max, step, value: def, reset: def, fmt, title, onInput: (v) => mset({ [key]: v }) });
      const D = defaults().mixer;

      ctl.low = sl('low', 'Low', -24, 6, 0.5, D.low, dB, 'Bass below about 250 Hz');
      ctl.mid = sl('mid', 'Mid', -24, 6, 0.5, D.mid, dB, 'Around 1 kHz');
      ctl.high = sl('high', 'High', -24, 6, 0.5, D.high, dB, 'Treble above about 3 kHz');
      ctl.kill = {};
      const killRow = h('div', { class: 'dj-chips' });
      ['low', 'mid', 'high'].forEach((b, i) => {
        ctl.kill[b] = toggle({ label: `Kill ${b}`, kbd: `⇧${i + 1}`, onChange: () => kill(b) });
        killRow.append(ctl.kill[b].el);
      });
      ctl.meter = h('i');
      ctl.filter = sl('filter', 'Filter', -1, 1, 0.01, 0, fmtFilter, 'Left darkens (low-pass), right thins (high-pass). Double-click to open it.');
      ctl.res = sl('res', 'Resonance', 0.5, 12, 0.1, D.res, (v) => v.toFixed(1), 'A sharper peak at the cutoff');
      ctl.echoMix = sl('echoMix', 'Echo', 0, 1, 0.01, 0, pct, 'How much echo is added');
      ctl.echoBeats = chips({ label: 'Echo length', options: ECHO_BEATS.map((id) => ({ id, label: id })), value: D.echoBeats, onChange: (id) => mset({ echoBeats: id }) });
      ctl.echoFb = sl('echoFb', 'Repeats', 0, 0.9, 0.01, D.echoFb, pct, 'How long the echo keeps repeating');
      ctl.echoMs = sl('echoMs', 'Echo time', 50, 1500, 10, D.echoMs, (v) => `${Math.round(v)} ms`, 'Used while the tempo is unknown');
      ctl.flangMix = sl('flangMix', 'Flanger', 0, 1, 0.01, 0, pct, 'The swooshing, jet-plane effect');
      ctl.flangRate = sl('flangRate', 'Rate', 0.05, 5, 0.05, D.flangRate, (v) => `${v.toFixed(2)} Hz`);
      ctl.flangDepth = sl('flangDepth', 'Depth', 0, 1, 0.01, D.flangDepth, pct);
      ctl.width = sl('width', 'Stereo width', 0, 1.5, 0.01, 1, (v) => (v === 1 ? 'Normal' : v < 0.02 ? 'Mono' : pct(v)), '0% is mono, 100% is as recorded, above is wider');

      ctl.strips = h('div', { class: 'dj-stack' });
      ctl.bpm = h('span', { class: 'dj-label', text: '' });
      ctl.cues = [0, 1, 2, 3].map((i) => {
        const b = h('button', { class: 'dj-chip', type: 'button', text: `Set ${i + 1}` });
        b.addEventListener('click', (e) => cue(i, e.shiftKey));
        b.addEventListener('contextmenu', (e) => { e.preventDefault(); cue(i, true); });
        return b;
      });
      ctl.mixName = h('input', { type: 'text', maxlength: '24', placeholder: 'Name this mix', 'aria-label': 'Mix name', class: 'dj-text' });
      ctl.mixList = h('div', { class: 'dj-stack' });
      mixes = loadMixes();

      const page = dj.drawer.addPage('mixer', 'Mixer');
      page.append(
        group('Level', 'what leaves the mixer', h('div', { class: 'strip-meter', 'aria-hidden': 'true' }, ctl.meter)),
        h('hr', { class: 'dj-sep' }),
        group('EQ', 'three bands', h('div', { class: 'dj-stack' }, ctl.low.el, ctl.mid.el, ctl.high.el, killRow)),
        h('hr', { class: 'dj-sep' }),
        group('Filter', 'sweep', h('div', { class: 'dj-stack' }, ctl.filter.el, ctl.res.el)),
        h('hr', { class: 'dj-sep' }),
        group('Echo', '', h('div', { class: 'dj-stack' }, ctl.echoMix.el, h('div', { class: 'dj-grid' }, h('span', { class: 'dj-label', text: 'Length' }), ctl.echoBeats.el), ctl.echoFb.el, ctl.echoMs.el)),
        h('hr', { class: 'dj-sep' }),
        group('Flanger', '', h('div', { class: 'dj-stack' }, ctl.flangMix.el, ctl.flangRate.el, ctl.flangDepth.el)),
        h('hr', { class: 'dj-sep' }),
        group('Stereo', '', ctl.width.el),
        h('hr', { class: 'dj-sep' }),
        group('Sounds', 'mute, solo and volume for each', ctl.strips),
        h('hr', { class: 'dj-sep' }),
        liveOff(group('Tempo and cues', 'jump around the track',
          h('div', { class: 'dj-stack' },
            h('div', { class: 'dj-grid' }, ctl.bpm, h('span', { class: 'dj-chips' }, button({ label: 'Tap tempo', title: 'Tap along with the beat', onClick: tap }), button({ label: 'Reset', onClick: () => { taps.length = 0; mset({ bpm: 0 }); } }))),
            h('div', { class: 'dj-grid' }, h('span', { class: 'dj-label', text: 'Beat jump' }), h('span', { class: 'dj-chips' },
              ...[-4, -1, 1, 4].map((n) => button({ label: n > 0 ? `+${n}` : `−${-n}`, title: `Jump ${Math.abs(n)} beat${Math.abs(n) > 1 ? 's' : ''} ${n > 0 ? 'ahead' : 'back'}`, onClick: () => jumpBeats(n) })))),
            h('div', { class: 'dj-grid' }, h('span', { class: 'dj-label', text: 'Hot cues' }), h('span', { class: 'dj-chips' }, ...ctl.cues))))),
        h('hr', { class: 'dj-sep' }),
        group('Saved mixes', 'the look and sound, not the room',
          h('div', { class: 'dj-stack' },
            h('div', { class: 'dj-grid' }, ctl.mixName, button({ label: 'Save', onClick: () => {
              const name = ctl.mixName.value.trim().slice(0, 24);
              if (!name) return dj.ui.toast('Give the mix a name first', { warn: true, ms: 1500 });
              mixes = [{ name, settings: mixSubset(dj.settings) }, ...mixes.filter((m) => m.name !== name)].slice(0, 12);
              saveMixes(mixes);
              ctl.mixName.value = '';
              paintMixes();
            } })),
            ctl.mixList)),
        h('hr', { class: 'dj-sep' }),
        button({ label: 'Reset mixer', title: 'EQ, filter, echo, flanger and width back to neutral', onClick: () => {
          const { cues, bpm: _b, ...rest } = defaults().mixer;
          chan.clear(); stripKey = '';
          mset(rest);
        } }),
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
      an.getFloatTimeDomainData(meterBuf);
      let p = 0;
      for (let i = 0; i < meterBuf.length; i++) p = Math.max(p, Math.abs(meterBuf[i]));
      peak = p > peak ? p : peak * 0.9;
      ctl.meter.style.transform = `scaleX(${Math.min(1, peak).toFixed(3)})`;
      ctl.meter.parentElement.classList.toggle('hot', peak > 0.95);
    },
  };
}
