// Visual sensitivity (DJ_PLAN.md D2): the Deck slider, the Visuals settings page, and the shared numbers
// (`store.state.visCfg`) that the 3D scene and the scope read every frame. Changes the picture only, never the sound.
import { slider, toggle, chips, field, fold, button, h } from '../ui/dom.js';
import { fmt } from '../ui/format.js';
import { buildVisCfg, createAutoGain } from '../visuals/reactivity.js';

const pct = fmt.pct;
const AUTO_BINS = 192; // about 40 Hz to 4 kHz: where most of the music's body is

export function visFeature() {
  let dj;
  const ctl = {};
  const auto = createAutoGain();
  let freq = null;
  const reduced = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  function rebuild() {
    const cfg = buildVisCfg(dj.active.vis, { reduced });
    cfg.solo = dj.store.state.visSolo ?? null; // a part being "found" in the legend survives the rebuild
    dj.store.state.visCfg = cfg;
    if (!dj.active.vis.auto) auto.reset();
  }

  function paint() {
    const v = dj.settings.vis;
    ctl.sens.set(v.sens);
    ctl.gate.set(v.gate);
    ctl.smooth.set(v.smoothing);
    ctl.auto.set(v.auto);
    ctl.bass.set(v.trim.bass);
    ctl.mid.set(v.trim.mid);
    ctl.high.set(v.trim.high);
  }

  return {
    id: 'vis',

    init(d) {
      dj = d;
      const set = (patch) => dj.set({ vis: patch });
      const sensOpts = {
        min: 0.25, max: 3, step: 0.05, value: 1, reset: 1, fmt: pct,
        title: 'How strongly the picture follows the audio. Double-click: 100%.',
        onInput: (v) => set({ sens: v }),
      };
      ctl.sens = slider({ label: 'Sensitivity', ...sensOpts });
      ctl.gate = slider({ label: 'Gate', min: 0, max: 0.2, step: 0.01, value: 0, reset: 0, fmt: pct, title: 'Ignore very quiet signal (hiss, room noise)', onInput: (v) => set({ gate: v }) });
      ctl.smooth = chips({
        label: 'Smoothing',
        options: [{ id: 'fast', label: 'Fast', title: 'Snappy, follows every note' }, { id: 'normal', label: 'Normal' }, { id: 'slow', label: 'Slow', title: 'Calm, smooth movement' }],
        value: 'normal',
        onChange: (id) => set({ smoothing: id }),
      });
      ctl.auto = toggle({ label: 'Auto level', title: 'Lifts quiet tracks so the picture still moves', onChange: (on) => set({ auto: on }) });
      const trim = (key, label) => slider({ label, min: 0, max: 2, step: 0.05, value: 1, reset: 1, fmt: pct, onInput: (v) => set({ trim: { [key]: v } }) });
      ctl.bass = trim('bass', 'Low');
      ctl.mid = trim('mid', 'Mid');
      ctl.high = trim('high', 'High');

      // Scene › Lights: how strongly the picture follows the sound (never the sound itself).
      const page = dj.drawer.addPage('visuals', 'Visuals');
      page.append(
        fold('Response', { key: 'lights.response', open: false },
          ctl.sens.el,
          ctl.gate.el,
          field('Smoothing', ctl.smooth.el),
          ctl.auto.el,
          h('p', { class: 'block-note', text: 'Picture only; the audio is unchanged.' }),
          reduced ? h('p', { class: 'block-note', text: 'Reduced motion: capped at 100%.' }) : null).el,
        fold('Band response', { key: 'lights.trim', open: false }, ctl.bass.el, ctl.mid.el, ctl.high.el,
          h('div', { class: 'row end' }, button({ label: 'Reset', title: 'Response back to neutral', onClick: () => set({ sens: 1, gate: 0, smoothing: 'normal', auto: false, trim: { bass: 1, mid: 1, high: 1 } }) }))).el,
      );
      rebuild();
      paint();
    },

    onSettings() {
      rebuild();
      paint();
    },
    onLock() { rebuild(); },

    update(now, dt) {
      const cfg = dj.store.state.visCfg;
      if (!cfg.auto) return;
      const master = dj.engine.analysers.master;
      if (!master) return;
      if (!freq) freq = new Uint8Array(master.frequencyBinCount);
      master.getByteFrequencyData(freq);
      const n = Math.min(AUTO_BINS, freq.length);
      let s = 0;
      for (let i = 1; i < n; i++) s += freq[i];
      cfg.gain = auto.update(s / (n - 1) / 255, dt);
    },
  };
}
