// "What is what" (DJ_PLAN.md D3): a live legend of the current room's moving parts with an on/off switch each,
// the crossover sliders, and an optional Bass/Mid/High meter on the 3D view. Lives at the top of the Visuals page.
import { h, group, slider, toggle, button } from '../ui/dom.js';
import { DRIVERS, layersFor, rangeText } from '../visuals/layerInfo.js';
import { setStyle } from '../ui/changeOnly.js';

const WORLD_LABEL = { dj: 'the club', lake: 'the lake', hall: 'the stone hall' };
const SOLO_MS = 3000;

export function legendFeature() {
  let dj;
  let page;
  let host; // the legend's list
  let rows = []; // { l, row, meter, drvEl, toggleBtn }
  let builtFor = null;
  let soloTimer = null;
  let mini = null;
  const ctl = {};

  const cfg = () => dj.store.state.visCfg;

  function setSolo(id) {
    dj.store.state.visSolo = id;
    if (cfg()) cfg().solo = id;
  }
  function findFor(id) {
    clearTimeout(soloTimer);
    setSolo(id);
    soloTimer = setTimeout(() => setSolo(null), SOLO_MS);
  }

  function driverText(l) {
    const d = DRIVERS[l.driver];
    const r = rangeText(l.driver, cfg());
    return r ? `${d.label} · ${r}` : d.label;
  }

  const keyFor = (world) => `${world}|${layersFor(world, dj.settings.room).map((l) => l.id).join()}`;

  function build(world) {
    builtFor = keyFor(world);
    host.textContent = '';
    rows = layersFor(world, dj.settings.room).map((l) => {
      const d = DRIVERS[l.driver];
      const meter = h('i');
      const drvEl = h('span', { class: 'lg-drv', text: driverText(l) });
      const t = toggle({ label: '', on: dj.settings.vis.layers[l.id] !== false, title: `Show or hide: ${l.label}`, onChange: (on) => dj.set({ vis: { layers: { [l.id]: on } } }) });
      t.btn.classList.add('lg-toggle');
      t.btn.setAttribute('aria-label', `Show ${l.label}`);
      const row = h('div', { class: 'lg-row', style: `--c:${d.color}` },
        h('i', { class: 'lg-sw', title: d.note ?? d.label }),
        h('div', { class: 'lg-main' },
          h('b', { text: l.label }), drvEl, h('span', { class: 'lg-note', text: l.note }),
          h('div', { class: 'lg-ctl' },
            l.driver === 'ambient' ? h('span', { class: 'lg-meter none' }) : h('span', { class: 'lg-meter', 'aria-hidden': 'true' }, meter),
            button({ label: 'Find', title: 'Show only this part for a few seconds', onClick: () => findFor(l.id), cls: 'lg-find' }),
            t.el)),
      );
      row.addEventListener('pointerenter', () => { clearTimeout(soloTimer); setSolo(l.id); });
      row.addEventListener('pointerleave', () => setSolo(null));
      host.append(row);
      return { l, row, meter, drvEl, t };
    });
    if (!rows.length) host.append(h('p', { class: 'dj-note', text: 'This room has nothing to list.' }));
    title.textContent = WORLD_LABEL[world] ?? world;
  }

  /** Re-reads switches and the pitch ranges (after a settings change). */
  function paint() {
    const flags = dj.settings.vis.layers;
    const kill = dj.settings.mixer.kill;
    const KILL_KEY = { bass: 'low', mid: 'mid', high: 'high' }; // the visuals say bass, the mixer says low
    for (const r of rows) {
      r.row.classList.toggle('killed', !!kill[KILL_KEY[r.l.driver]]);
      r.t.set(flags[r.l.id] !== false);
      r.drvEl.textContent = driverText(r.l);
    }
    ctl.lowMid.set(dj.settings.vis.lowMid);
    ctl.midHigh.set(dj.settings.vis.midHigh);
    ctl.mini.set(dj.settings.vis.miniLegend);
    if (mini) mini.el.hidden = !dj.settings.vis.miniLegend;
  }

  let title;
  const hz = (v) => (v >= 1000 ? `${(v / 1000).toFixed(1)} kHz` : `${Math.round(v)} Hz`);

  return {
    id: 'legend',

    init(d) {
      dj = d;
      page = dj.drawer.addPage('visuals', 'Visuals');
      title = h('span', { class: 'muted', text: '' });
      host = h('div', { class: 'lg-list' });
      ctl.lowMid = slider({ label: 'Bass ends', min: 80, max: 300, step: 5, value: 145, reset: 145, fmt: hz, title: 'Where Bass stops and Mid starts. Moves every Bass and Mid effect with it.', onInput: (v) => dj.set({ vis: { lowMid: v } }) });
      ctl.midHigh = slider({ label: 'High starts', min: 1000, max: 6000, step: 100, value: 2500, reset: 2500, fmt: hz, title: 'Where Mid stops and High starts', onInput: (v) => dj.set({ vis: { midHigh: v } }) });
      ctl.mini = toggle({ label: 'Show Bass / Mid / High meters on the 3D view', onChange: (on) => dj.set({ vis: { miniLegend: on } }) });

      const all = button({ label: 'Show all', title: 'Switch every part back on', onClick: () => dj.set({ vis: { layers: Object.fromEntries(rows.map((r) => [r.l.id, true])) } }) });
      const sec = h('div', { class: 'lg-wrap' },
        h('div', { class: 'group' },
          h('div', { class: 'group-label' }, h('span', { text: 'What is what' }), title),
          h('p', { class: 'dj-note', text: 'Hover a row to see only that part. Switch a part off to see the room without it.' }),
          host,
          h('div', { class: 'dj-grid', style: 'margin-top:8px' }, all)),
        h('div', { class: 'group' },
          h('div', { class: 'group-label' }, h('span', { text: 'Where the ranges split' })),
          h('div', { class: 'dj-stack' }, ctl.lowMid.el, ctl.midHigh.el, ctl.mini.el)),
        h('hr', { class: 'dj-sep' }));
      page.prepend(sec);

      // the optional Bass / Mid / High meters on the 3D view
      const meters = ['bass', 'mid', 'high'].map((k) => ({ k, i: h('i') }));
      mini = {
        el: h('div', { class: 'mini-legend', hidden: true, 'aria-hidden': 'true' },
          ...meters.map((m) => h('span', { class: 'ml-row', style: `--c:${DRIVERS[m.k].color}` }, h('b', { text: DRIVERS[m.k].label }), h('span', { class: 'lg-meter' }, m.i)))),
        meters,
      };
      document.getElementById('scene3d')?.parentElement?.append(mini.el);
    },

    onSettings() {
      if (!rows.length || builtFor !== keyFor(dj.store.state.world)) build(dj.store.state.world);
      paint();
    },
    onLock() { if (rows.length) paint(); },

    update() {
      const world = dj.store.state.world;
      if (builtFor !== keyFor(world) && cfg()) { build(world); paint(); }
      const lv = dj.getScene?.()?.levels();
      if (!lv) return;
      if (mini && !mini.el.hidden) for (const m of mini.meters) setStyle(m.i, 'transform', `scaleX(${Math.min(1, lv[m.k]).toFixed(3)})`);
      if (page.offsetParent === null) return; // its tool is folded away
      for (const r of rows) if (r.meter.isConnected) setStyle(r.meter, 'transform', `scaleX(${Math.min(1, lv[r.l.driver] ?? 0).toFixed(3)})`);
    },
  };
}
