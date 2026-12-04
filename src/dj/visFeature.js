// Visual sensitivity (DJ_PLAN.md D2): the Deck slider, the Visuals settings page, and the shared numbers
// (`store.state.visCfg`) that the 3D scene and the scope read every frame. Changes the picture only, never the sound.
import { slider, toggle, chips, group, button, h } from '../ui/dom.js';
import { buildVisCfg, createAutoGain } from '../visuals/reactivity.js';

const pct = (v) => `${Math.round(v * 100)}%`;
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
    ctl.deckSens.set(v.sens);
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
        title: 'How strongly the picture reacts to the sound. The sound itself does not change. Double-click to reset.',
        onInput: (v) => set({ sens: v }),
      };
      ctl.deckSens = slider({ label: 'Sensitivity', ...sensOpts });
      dj.deck.rows.knobs.append(ctl.deckSens.el);

      ctl.sens = slider({ label: 'Sensitivity', ...sensOpts });
      ctl.gate = slider({ label: 'Hiss gate', min: 0, max: 0.2, step: 0.01, value: 0, reset: 0, fmt: pct, title: 'Ignore very quiet sound, so hiss and room noise do not move the picture', onInput: (v) => set({ gate: v }) });
      ctl.smooth = chips({
        label: 'Smoothing',
        options: [{ id: 'fast', label: 'Fast', title: 'Snappy, follows every note' }, { id: 'normal', label: 'Normal' }, { id: 'slow', label: 'Slow', title: 'Calm, smooth movement' }],
        value: 'normal',
        onChange: (id) => set({ smoothing: id }),
      });
      ctl.auto = toggle({ label: 'Auto level', title: 'Slowly lifts quiet tracks so the picture still moves', onChange: (on) => set({ auto: on }) });
      const trim = (key, label) => slider({ label, min: 0, max: 2, step: 0.05, value: 1, reset: 1, fmt: pct, onInput: (v) => set({ trim: { [key]: v } }) });
      ctl.bass = trim('bass', 'Bass');
      ctl.mid = trim('mid', 'Mid');
      ctl.high = trim('high', 'High');

      const page = dj.drawer.addPage('visuals', 'Visuals');
      page.append(
        group('Sensitivity', 'picture only, never the sound',
          h('div', { class: 'dj-stack' },
            ctl.sens.el,
            ctl.gate.el,
            h('div', { class: 'dj-grid' }, h('span', { class: 'dj-label', text: 'Smoothing' }), ctl.smooth.el),
            ctl.auto.el,
            reduced ? h('p', { class: 'dj-note', text: 'Reduced motion is on, so sensitivity above 100% is not applied.' }) : null)),
        h('hr', { class: 'dj-sep' }),
        group('Levels by range', 'make one part livelier or calmer',
          h('div', { class: 'dj-stack' }, ctl.bass.el, ctl.mid.el, ctl.high.el)),
        h('hr', { class: 'dj-sep' }),
        button({ label: 'Reset visuals', title: 'Back to normal sensitivity', onClick: () => set({ sens: 1, gate: 0, smoothing: 'normal', auto: false, trim: { bass: 1, mid: 1, high: 1 } }) }),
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
