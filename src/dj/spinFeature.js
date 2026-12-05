// Auto orbit (DJ_PLAN.md D4): sounds revolve around the listener at a set rate.
// Each frame the chosen sounds are turned by a small angle (added to their azimuth), so dragging, paths and the
// grab/drop rules keep working: a held sound is skipped and carries on from wherever it is dropped.
import { h, slider, toggle, chips, field, button } from '../ui/dom.js';
import { fmt } from '../ui/format.js';
import { CONFIG } from '../config.js';
import { lapSeconds, targetDegPerSec, easeSpeed, waveOffsets, spinnerIds, spreadAz, turned } from '../mapping/spin.js';

const S = CONFIG.DJ.SPIN;
const MAP = CONFIG.MAP;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function spinFeature() {
  let dj;
  let engine;
  const ctl = {};
  const reduced = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let speedNow = 0; // degrees per second, eased
  let angle = 0; // accumulated turn (radians), drives the optional height and distance waves
  let lastWave = { el: 0, dist: 0 };

  const bpm = () => dj.settings.mixer.bpm || engine.tracks[dj.store.state.trackIndex]?.bpm || 0;

  function lap() {
    const s = dj.active.spin;
    return lapSeconds({ lapS: s.lapS, sync: s.sync, bpm: bpm(), speed: dj.active.speed });
  }

  function toggleSpin() {
    if (dj.locked) return dj.ui.toast('Auto-orbit is off during study runs', { warn: true, ms: 1500 });
    const on = !dj.settings.spin.on;
    dj.set({ spin: { on } });
    dj.ui.toast(on ? 'Auto-orbit on' : 'Auto-orbit off', { ms: 900 });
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
    if (list.length < 2) return dj.ui.toast('Needs two or more orbiting sources', { warn: true, ms: 1800 });
    const az = spreadAz(list.length, list[0].az);
    list.forEach((s, i) => place(s, az[i]));
    dj.ui.toast('Spread evenly', { ms: 1200 });
  }

  function paint() {
    const s = dj.settings.spin;
    ctl.lap.set(s.lapS);
    ctl.lap.input.disabled = s.sync !== 'off' && bpm() > 0;
    ctl.pageOn.set(s.on);
    ctl.dir.set(s.dir);
    ctl.sync.set(s.sync);
    ctl.who.set(s.who);
    ctl.height.set(s.heightWave);
    ctl.dist.set(s.distBreathe);
    ctl.paused.set(s.whilePaused);
    ctl.lap.el.classList.toggle('is-off', ctl.lap.input.disabled);
    // tempo line only when it adds information: the effective rate under beat sync, or why sync cannot apply
    ctl.tempo.textContent = bpm() > 0
      ? (s.sync !== 'off' ? `${Math.round(bpm())} BPM · ${lap().toFixed(1)} s/rev` : '')
      : (s.sync !== 'off' ? 'Tempo unknown: using Rate. Tap tempo in Mix.' : '');
    ctl.tempo.hidden = !ctl.tempo.textContent;
  }

  return {
    id: 'spin',
    toggle: toggleSpin,
    /** For the 2D map: is it turning, and which way. */
    state: () => ({ on: Math.abs(speedNow) > 0.05, dir: speedNow >= 0 ? 'cw' : 'ccw' }),

    init(d) {
      dj = d;
      engine = d.engine;

      // MOTION group of the Source tab. One control per setting, no duplicates: which sources orbit is set on
      // each channel strip (the ring button), so there is no separate checklist here.
      ctl.pageOn = toggle({ label: 'Auto-orbit', kbd: 'G', title: 'Sources circle the listener  G', onChange: (on) => {
        if (dj.locked) { paint(); return dj.ui.toast('Auto-orbit is off during study runs', { warn: true, ms: 1500 }); }
        dj.set({ spin: { on } });
      } });
      ctl.dir = chips({ label: 'Direction', options: [{ id: 'cw', label: '↻ CW', title: 'Clockwise' }, { id: 'ccw', label: '↺ CCW', title: 'Anticlockwise' }], value: 'cw', onChange: (id) => dj.set({ spin: { dir: id } }) });
      ctl.lap = slider({ label: 'Rate', min: S.LAP_MIN_S, max: S.LAP_MAX_S, step: 1, value: S.DEFAULT_LAP_S, reset: S.DEFAULT_LAP_S, fmt: fmt.rev, title: 'Seconds per revolution (used when Sync is Free)', onInput: (v) => dj.set({ spin: { lapS: v } }) });
      ctl.sync = chips({
        label: 'Sync',
        options: [{ id: 'off', label: 'Free', title: 'Use Rate' }, { id: '1', label: '1' }, { id: '2', label: '2' }, { id: '4', label: '4' }, { id: '8', label: '8' }],
        value: 'off',
        onChange: (id) => dj.set({ spin: { sync: id } }),
      });
      ctl.who = chips({ label: 'Sources', options: [{ id: 'all', label: 'All' }, { id: 'focused', label: 'Selected' }, { id: 'chosen', label: 'Marked', title: 'The sources marked with the orbit button on their strip' }], value: 'all', onChange: (id) => dj.set({ spin: { who: id } }) });
      ctl.height = toggle({ label: 'Rise and fall', title: 'Elevation follows the orbit, once per revolution', onChange: (on) => dj.set({ spin: { heightWave: on } }) });
      ctl.dist = toggle({ label: 'Move in and out', title: 'Distance breathes twice per revolution', onChange: (on) => dj.set({ spin: { distBreathe: on } }) });
      ctl.paused = toggle({ label: 'Orbit while paused', onChange: (on) => dj.set({ spin: { whilePaused: on } }) });
      ctl.tempo = h('p', { class: 'block-note mono', text: '' });

      const page = dj.drawer.addPage('motion', 'Motion');
      page.append(
        ctl.pageOn.el,
        field('Direction', ctl.dir.el),
        ctl.lap.el,
        field('Sync · bars', ctl.sync.el),
        ctl.tempo,
        field('Sources', ctl.who.el),
        ctl.height.el,
        ctl.dist.el,
        ctl.paused.el,
        h('div', { class: 'row' }, button({ label: 'Spread evenly', title: 'Equal angles between the orbiting sources', onClick: spread })),
        reduced ? h('p', { class: 'block-note', text: 'Reduced motion: at most 10°/s.' }) : null,
      );
      paint();
    },

    onSettings() { paint(); },
    onLock() { paint(); },
    onTrack() {
      // sound ids belong to a track, so a "chosen" list from the last track would point at the wrong sounds
      if (dj.settings.spin.ids.length) dj.set({ spin: { ids: [] } });
    },

    update(now, dt) {
      const st = dj.store.state;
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
