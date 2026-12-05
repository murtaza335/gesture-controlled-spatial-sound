// Auto orbit (DJ_PLAN.md D4): sounds revolve around the listener at a set rate.
// Each frame the chosen sounds are turned by a small angle (added to their azimuth), so dragging, paths and the
// grab/drop rules keep working: a held sound is skipped and carries on from wherever it is dropped.
import { h, slider, toggle, chips, group, button } from '../ui/dom.js';
import { CONFIG } from '../config.js';
import { lapSeconds, targetDegPerSec, easeSpeed, waveOffsets, spinnerIds, spreadAz, turned } from '../mapping/spin.js';

const S = CONFIG.DJ.SPIN;
const MAP = CONFIG.MAP;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const secs = (v) => `${Math.round(v)} s`;

export function spinFeature() {
  let dj;
  let engine;
  const ctl = {};
  const reduced = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let speedNow = 0; // degrees per second, eased
  let angle = 0; // accumulated turn (radians), drives the optional height and distance waves
  let lastWave = { el: 0, dist: 0 };
  let listKey = '';
  let checks = new Map();

  const bpm = () => dj.settings.mixer.bpm || engine.tracks[dj.store.state.trackIndex]?.bpm || 0;

  function lap() {
    const s = dj.active.spin;
    return lapSeconds({ lapS: s.lapS, sync: s.sync, bpm: bpm(), speed: dj.active.speed });
  }

  function toggleSpin() {
    if (dj.locked) return dj.ui.toast('Orbit is off during study runs', { warn: true, ms: 1500 });
    const on = !dj.settings.spin.on;
    dj.set({ spin: { on } });
    dj.ui.toast(on ? 'Orbit on' : 'Orbit off', { ms: 900 });
  }

  function place(src, az) {
    src.az = az;
    engine.setSourcePosition(src.id, src.az, src.el, src.dist);
    engine.pathDrop(src.id, { az: src.az, el: src.el, dist: src.dist }, performance.now()); // a moving sound continues from here
  }

  function spread() {
    const st = dj.store.state;
    const ids = spinnerIds(dj.settings.spin, st.sources, st.focusedSourceId, st.grabbedSourceId);
    const list = st.sources.filter((s) => ids.includes(s.id));
    if (list.length < 2) return dj.ui.toast('Pick at least two sounds to spread', { warn: true, ms: 1800 });
    const az = spreadAz(list.length, list[0].az);
    list.forEach((s, i) => place(s, az[i]));
    dj.ui.toast('Sounds spread evenly around you', { ms: 1400 });
  }

  function paint() {
    const s = dj.settings.spin;
    ctl.mode.set(s.on ? s.dir : 'off');
    ctl.lap.set(s.lapS);
    ctl.lap.input.disabled = s.sync !== 'off' && bpm() > 0;
    ctl.pageOn.set(s.on);
    ctl.dir.set(s.dir);
    ctl.sync.set(s.sync);
    ctl.who.set(s.who);
    ctl.height.set(s.heightWave);
    ctl.dist.set(s.distBreathe);
    ctl.paused.set(s.whilePaused);
    ctl.tempo.textContent = bpm() > 0
      ? `Tempo ${Math.round(bpm())} BPM${s.sync !== 'off' ? `: one lap every ${lap().toFixed(1)} s` : ''}`
      : 'Tempo unknown for this track, so Beat lock uses the lap time above (tap a tempo in the Mixer).';
    ctl.chosen.hidden = s.who !== 'chosen';
    for (const [id, c] of checks) c.set(s.ids.includes(id));
  }

  function buildChosen() {
    const st = dj.store.state;
    const key = st.sources.map((s) => `${s.id}:${s.name}`).join('|');
    if (key === listKey) return;
    listKey = key;
    ctl.chosen.textContent = '';
    checks = new Map();
    for (const s of st.sources) {
      const t = toggle({
        label: s.name,
        on: dj.settings.spin.ids.includes(s.id),
        onChange: (on) => {
          const ids = new Set(dj.settings.spin.ids);
          if (on) ids.add(s.id); else ids.delete(s.id);
          dj.set({ spin: { ids: [...ids] } });
        },
      });
      checks.set(s.id, t);
      ctl.chosen.append(t.el);
    }
  }

  return {
    id: 'spin',
    toggle: toggleSpin,
    /** For the 2D map: is it turning, and which way. */
    state: () => ({ on: Math.abs(speedNow) > 0.05, dir: speedNow >= 0 ? 'cw' : 'ccw' }),

    init(d) {
      dj = d;
      engine = d.engine;

      // Deck: Off / clockwise / anticlockwise, and the lap time
      ctl.mode = chips({
        label: 'Orbit',
        options: [{ id: 'off', label: 'Orbit off', title: 'Sounds stay where you put them (G)' }, { id: 'cw', label: '↻', title: 'Sounds circle you clockwise (G)' }, { id: 'ccw', label: '↺', title: 'Sounds circle you anticlockwise' }],
        value: 'off',
        onChange: (id) => {
          if (dj.locked) { paint(); return dj.ui.toast('Orbit is off during study runs', { warn: true, ms: 1500 }); }
          dj.set(id === 'off' ? { spin: { on: false } } : { spin: { on: true, dir: id } });
        },
      });
      ctl.lap = slider({ label: 'Lap', min: S.LAP_MIN_S, max: S.LAP_MAX_S, step: 1, value: S.DEFAULT_LAP_S, reset: S.DEFAULT_LAP_S, fmt: secs, title: 'Seconds for one full turn around you', onInput: (v) => dj.set({ spin: { lapS: v } }) });

      // Motion page
      ctl.pageOn = toggle({ label: 'Orbit: sounds circle you', kbd: 'G', onChange: (on) => dj.set({ spin: { on } }) });
      ctl.dir = chips({ label: 'Direction', options: [{ id: 'cw', label: '↻ Clockwise' }, { id: 'ccw', label: '↺ Anticlockwise' }], value: 'cw', onChange: (id) => dj.set({ spin: { dir: id } }) });
      ctl.sync = chips({
        label: 'Lock to the beat',
        options: [{ id: 'off', label: 'Free', title: 'Use the lap time' }, { id: '1', label: '1 bar' }, { id: '2', label: '2 bars' }, { id: '4', label: '4 bars' }, { id: '8', label: '8 bars' }],
        value: 'off',
        onChange: (id) => dj.set({ spin: { sync: id } }),
      });
      ctl.who = chips({ label: 'Which sounds', options: [{ id: 'all', label: 'All' }, { id: 'focused', label: 'Focused' }, { id: 'chosen', label: 'Chosen' }], value: 'all', onChange: (id) => dj.set({ spin: { who: id } }) });
      ctl.chosen = h('div', { class: 'dj-stack' });
      ctl.height = toggle({ label: 'Rise and fall once per lap', title: 'Sounds gently move up and down as they circle', onChange: (on) => dj.set({ spin: { heightWave: on } }) });
      ctl.dist = toggle({ label: 'Move in and out', title: 'Sounds come a little nearer and go a little further twice per lap', onChange: (on) => dj.set({ spin: { distBreathe: on } }) });
      ctl.paused = toggle({ label: 'Keep circling while paused', onChange: (on) => dj.set({ spin: { whilePaused: on } }) });
      ctl.tempo = h('p', { class: 'dj-note', text: '' });

      const page = dj.drawer.addPage('motion', 'Motion');
      page.append(
        h('div', { class: 'dj-stack tool-first' }, ctl.mode.el, ctl.lap.el),
        h('hr', { class: 'dj-sep' }),
        group('Orbit', 'sounds circle around you',
          h('div', { class: 'dj-stack' },
            ctl.pageOn.el,
            h('div', { class: 'dj-grid' }, h('span', { class: 'dj-label', text: 'Direction' }), ctl.dir.el),
            h('div', { class: 'dj-grid' }, h('span', { class: 'dj-label', text: 'Beat lock' }), ctl.sync.el),
            ctl.tempo,
            reduced ? h('p', { class: 'dj-note', text: 'Reduced motion is on, so the orbit never goes faster than 10° a second.' }) : null)),
        h('hr', { class: 'dj-sep' }),
        group('Who orbits', 'a sound you are holding stays put',
          h('div', { class: 'dj-stack' }, ctl.who.el, ctl.chosen, button({ label: 'Spread evenly', title: 'Space these sounds at equal angles around you', onClick: spread }))),
        h('hr', { class: 'dj-sep' }),
        group('Extras', '',
          h('div', { class: 'dj-stack' }, ctl.height.el, ctl.dist.el, ctl.paused.el)),
      );
      paint();
    },

    onSettings() { paint(); },
    onLock() { paint(); },
    onTrack() {
      // sound ids belong to a track, so a "chosen" list from the last track would point at the wrong sounds
      if (dj.settings.spin.ids.length) dj.set({ spin: { ids: [] } });
      listKey = '';
    },

    update(now, dt) {
      const st = dj.store.state;
      if (st.sources.length) buildChosen();
      const s = dj.active.spin;
      const blocked = dj.blocked?.() ?? false; // First Night needs the sounds where its script put them
      const holdPaused = !st.playing && !s.whilePaused;
      const target = s.on && !blocked && !holdPaused ? targetDegPerSec({ on: true, lapSec: lap(), dir: s.dir, reduced }) : 0;
      speedNow = easeSpeed(speedNow, target, dt);
      if (target === 0 && Math.abs(speedNow) < 0.02) { speedNow = 0; return; }

      const dDeg = speedNow * dt;
      angle += (dDeg * Math.PI) / 180;
      const w = waveOffsets(angle, s);
      const dEl = w.el - lastWave.el;
      const dDist = w.dist - lastWave.dist;
      lastWave = w;

      for (const id of spinnerIds(s, st.sources, st.focusedSourceId, st.grabbedSourceId)) {
        const src = st.sources.find((x) => x.id === id);
        if (!src) continue;
        if (engine.followers.has(id)) {
          engine.nudgePath(id, { az: dDeg, el: dEl, dist: dDist }); // a gliding sound keeps its own route, turned round you
        } else {
          src.az = turned(src.az, dDeg);
          src.el = clamp(src.el + dEl, MAP.elMin, MAP.elMax);
          src.dist = clamp(src.dist + dDist, MAP.distMin, MAP.distMax);
          engine.setSourcePosition(id, src.az, src.el, src.dist);
        }
      }
    },
  };
}
