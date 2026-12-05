// The picked-sound card at the top of the right panel (UX_PLAN.md §3.3): whose tone the sliders below belong to,
// where that sound is in words, and its Mute / Solo / Orbit buttons. Reads the store; changes go through the DJ mixer
// and spin features so the Mix tool's channel strips and the Move tool always agree with it.
import { h } from './dom.js';
import { icon } from './icons.js';
import { sourceColor } from '../visuals/sourceColors.js';
import { placeText, orbitsNow, toggleOrbitPatch } from './links.js';

export function createSoundCard({ store, panelEl, getDj }) {
  const dot = h('span', { class: 'pick-dot' });
  const name = h('h2', { class: 'pick-name', text: '' });
  const where = h('p', { class: 'pick-where', text: '' });
  const btn = (key, label, ico, title) => {
    const b = h('button', { class: 'pick-btn', type: 'button', 'aria-pressed': 'false', title });
    b.append(icon(ico, 18), h('span', { text: label }));
    return b;
  };
  const mute = btn('mute', 'Mute', 'mute', 'Silence this sound');
  const solo = btn('solo', 'Solo', 'solo', 'Hear only this sound');
  const orbit = btn('orbit', 'Orbit', 'move', 'Take this sound in or out of the orbit (G turns the whole orbit on or off)');
  const root = h('div', { class: 'pick-card', role: 'group', 'aria-label': 'Picked sound' },
    h('div', { class: 'pick-head' }, dot, h('div', {}, h('span', { class: 'pick-cap', text: 'Picked sound' }), name)),
    where,
    h('div', { class: 'pick-actions' }, mute, solo, orbit));
  panelEl.prepend(root);

  const sel = () => store.state.sources.find((s) => s.id === store.state.focusedSourceId);
  mute.addEventListener('click', () => { const s = sel(); if (s) getDj().f.mixer?.toggleChannel(s.id, 'mute'); });
  solo.addEventListener('click', () => { const s = sel(); if (s) getDj().f.mixer?.toggleChannel(s.id, 'solo'); });
  orbit.addEventListener('click', () => {
    const s = sel();
    const dj = getDj();
    if (!s || !dj) return;
    if (dj.locked) return dj.ui.toast('Orbit is off during study runs', { warn: true, ms: 1500 });
    const st = store.state;
    dj.set({ spin: toggleOrbitPatch(dj.settings.spin, st.sources, st.focusedSourceId, s.id) });
  });

  const last = { text: '', mute: null, solo: null, orbit: null, id: null };
  const listMarks = new Map(); // sound id → was it marked as orbiting
  const mark = (b, on, key) => {
    if (last[key] === on) return;
    last[key] = on;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  };

  return {
    /** Cheap: only writes when something changed. Called every frame, and once after the track loads. */
    update(force = false) {
      const dj = getDj();
      const s = sel();
      root.hidden = !s;
      if (!s || !dj) return;
      if (force || last.id !== s.id) {
        last.id = s.id;
        dot.style.background = sourceColor(s.id);
        name.textContent = s.name;
      }
      const dir = placeText(s);
      const spinning = orbitsNow(dj.settings.spin, store.state.sources, store.state.focusedSourceId, s.id);
      const text = spinning ? `${dir} · orbiting every ${Math.round(dj.settings.spin.lapS)} s` : dir;
      if (text !== last.text) {
        last.text = text;
        where.textContent = text;
      }
      const ch = dj.f.mixer?.channel(s.id) ?? { mute: false, solo: false };
      mark(mute, !!ch.mute, 'mute');
      mark(solo, !!ch.solo, 'solo');
      mark(orbit, spinning, 'orbit');
      // every row of the Sounds list shows who is orbiting, not just the picked one
      for (const li of document.querySelectorAll('#sourceList .source')) {
        const id = Number(li.dataset.id);
        const on = orbitsNow(dj.settings.spin, store.state.sources, store.state.focusedSourceId, id);
        if (listMarks.get(li) !== on) { listMarks.set(li, on); li.classList.toggle('orbiting', on); }
      }
    },
  };
}
