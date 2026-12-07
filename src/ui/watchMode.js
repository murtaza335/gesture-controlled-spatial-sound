// Watch mode (UX_PLAN.md §4): the room and the waves fill the screen, and one small island of controls fades away
// when nothing is happening. This file builds the island and keeps it up to date; main.js owns entering and leaving
// (full screen, which view is shown) through `actions.setWatch`.
import { h } from './dom.js';
import { icon } from './icons.js';
import { controlsAlpha } from '../visuals/controlsFade.js';
import { formatTime } from '../audio/transport.js';
import { setStyle } from './changeOnly.js';

export const WATCH_HIDE_AFTER_MS = 2000; // plan: controls hide after 2 s without input

export const WATCH_ROOMS = [
  { id: 'dj', label: 'Club' },
  { id: 'lake', label: 'Lake' },
  { id: 'hall', label: 'Hall' },
];

/** Pure: how visible the island is, and whether the mouse pointer should hide too. */
export function islandState(now, lastInputAt, { busy = false, reducedMotion = false } = {}) {
  const alpha = controlsAlpha(now, lastInputAt, { busy, hideAfterMs: WATCH_HIDE_AFTER_MS, fadeMs: reducedMotion ? 1 : 400 });
  return { alpha, interactive: alpha > 0.05, hideCursor: alpha === 0 };
}

export function createWatchMode({ store, actions, mainEl, getDj, getScene, getEngine }) {
  const btn = (id, label, ico, title, onClick) => {
    const b = h('button', { class: 'wm-btn', id, type: 'button', 'aria-label': label, title, onclick: onClick });
    b.append(icon(ico, 20));
    return b;
  };
  const play = btn('wmPlay', 'Play or pause', 'pause', 'Play / pause (Space)', () => actions.togglePlay());
  play.classList.add('wm-play');
  const trackName = h('span', { class: 'wm-track', text: '' });
  const time = h('span', { class: 'wm-time', text: '0:00 / 0:00' });
  const sens = h('input', { id: 'wmReact', type: 'range', min: '0.25', max: '3', step: '0.05', 'aria-label': 'How strongly the room reacts' });
  sens.addEventListener('input', () => getDj()?.set({ vis: { sens: Number(sens.value) } }));
  sens.addEventListener('dblclick', () => { sens.value = '1'; getDj()?.set({ vis: { sens: 1 } }); });
  const roomBtns = WATCH_ROOMS.map((r) => {
    const b = h('button', { class: 'wm-pill', type: 'button', 'data-world': r.id, text: r.label, title: `Go to the ${r.label}` });
    b.addEventListener('click', () => actions.setWorld(r.id));
    return b;
  });
  const orbit = h('button', { class: 'wm-pill', id: 'wmOrbit', type: 'button', title: 'Sounds circle you (G)' });
  orbit.append(icon('move', 18), h('span', { text: 'Orbit' }));
  orbit.addEventListener('click', () => actions.toggleSpin());

  const island = h('div', { class: 'wm-island', role: 'toolbar', 'aria-label': 'Watch mode controls' },
    btn('wmPrev', 'Previous track', 'prev', 'Previous track ( [ )', () => actions.changeTrack(-1)),
    play,
    btn('wmNext', 'Next track', 'next', 'Next track ( ] )', () => actions.changeTrack(1)),
    h('span', { class: 'wm-info' }, trackName, time),
    h('span', { class: 'wm-sep', 'aria-hidden': 'true' }),
    h('label', { class: 'wm-react', for: 'wmReact' }, icon('lights', 18), h('span', { text: 'React' }), sens),
    h('span', { class: 'wm-sep', 'aria-hidden': 'true' }),
    h('span', { class: 'wm-rooms', role: 'group', 'aria-label': 'Room' }, ...roomBtns),
    orbit);

  const leave = h('button', { class: 'wm-leave', id: 'btnWatchExit', type: 'button', title: 'Leave Watch mode (Esc or F)', onclick: () => actions.setWatch(false) });
  leave.append(icon('unwatch', 18), h('span', { text: 'Leave Watch mode' }), h('kbd', { text: 'Esc' }));

  const meters = ['bass', 'mid', 'high'].map((k) => ({ k, fill: h('i') }));
  const meterBox = h('div', { class: 'wm-meters', role: 'img', 'aria-label': 'Bass, mid and high levels' },
    ...meters.map((m) => h('span', { class: `wm-meter wm-${m.k}` }, h('span', { class: 'wm-bar' }, m.fill), h('b', { text: m.k[0].toUpperCase() + m.k.slice(1) }))));

  const recDot = h('div', { class: 'wm-rec', hidden: true, role: 'status', 'aria-label': 'Recording' }, h('i', { class: 'rec-dot' }), h('span', { text: '00:00' }));
  const hint = h('p', { class: 'wm-hint', text: 'Controls hide after 2 s. Move the mouse or press any key to bring them back.' });
  const root = h('div', { class: 'wm', id: 'watchUi', hidden: true }, leave, meterBox, recDot, hint, island);
  mainEl.append(root);

  const reduced = matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  // Watch mode keeps its own idle clock from real input. The app's shared one is also refreshed every frame while
  // the mouse stands in for a hand over the stage, so it would never let these controls rest.
  let lastActive = performance.now();
  for (const type of ['pointermove', 'pointerdown', 'wheel', 'keydown', 'touchstart']) {
    window.addEventListener(type, () => { lastActive = performance.now(); }, { passive: true });
  }
  const last = { playing: null, track: '', time: '', world: null, orbit: null, sens: null, alpha: -1, cursor: null };

  return {
    el: root,
    /** Shows or hides the whole layer (called by actions.setWatch). */
    show(on) {
      root.hidden = !on;
      if (on) lastActive = performance.now(); // start visible
      mainEl.classList.toggle('wm-hide-cursor', false);
      last.alpha = -1;
    },
    /** Every frame while Watch mode is on. */
    update(now) {
      if (root.hidden) return;
      const st = store.state;
      const busy = st.grabbedSourceId != null;
      const s = islandState(now, lastActive, { busy, reducedMotion: reduced });
      if (s.alpha !== last.alpha) {
        last.alpha = s.alpha;
        const o = s.alpha.toFixed(2);
        island.style.opacity = o; meterBox.style.opacity = o; leave.style.opacity = o; hint.style.opacity = s.alpha > 0.99 ? '0.9' : '0';
        for (const el of [island, leave]) el.style.pointerEvents = s.interactive ? 'auto' : 'none';
      }
      if (s.hideCursor !== last.cursor) {
        last.cursor = s.hideCursor;
        mainEl.classList.toggle('wm-hide-cursor', s.hideCursor);
      }
      // a recording shows even when the controls have faded: you should always know it is running
      const rec = st.recording.phase === 'recording';
      if (recDot.hidden === rec) recDot.hidden = !rec;
      if (rec && recDot.lastChild.textContent !== st.recording.time) recDot.lastChild.textContent = st.recording.time;
      const lv = getScene()?.levels?.();
      if (lv) for (const m of meters) setStyle(m.fill, 'transform', `scaleY(${Math.min(1, lv[m.k] ?? 0).toFixed(3)})`);
      if (s.alpha === 0) return; // nothing else is visible
      if (last.playing !== st.playing) {
        last.playing = st.playing;
        play.replaceChildren(icon(st.playing ? 'pause' : 'play', 20));
        play.setAttribute('aria-label', st.playing ? 'Pause' : 'Play');
      }
      const name = st.tracks[st.trackIndex]?.name ?? '';
      if (name !== last.track) { last.track = name; trackName.textContent = name; }
      const eng = getEngine();
      const t = `${formatTime(eng.position())} / ${formatTime(eng.duration)}`;
      if (t !== last.time) { last.time = t; time.textContent = t; }
      if (st.world !== last.world) {
        last.world = st.world;
        for (const b of roomBtns) { const on = b.dataset.world === st.world; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
      }
      const dj = getDj();
      const sv = dj?.settings.vis.sens ?? 1;
      if (sv !== last.sens && document.activeElement !== sens) { last.sens = sv; sens.value = String(sv); }
      const orbiting = !!dj?.settings.spin.on;
      if (orbiting !== last.orbit) { last.orbit = orbiting; orbit.classList.toggle('on', orbiting); orbit.setAttribute('aria-pressed', String(orbiting)); }
    },
  };
}
