// The first-run tour (UX_PLAN.md §7): three short tips, each pointing at the part of the screen it is about.
// Shown once after Start, skippable with Esc, never during a study run. Replayable from Setup → Help and access.
import { h } from './dom.js';

const KEY = 'gsam.tour';

/** The three steps. `target` is a CSS selector; `place` is where the card sits relative to it. Pure data. */
export function tourSteps(inputMode) {
  return [
    {
      target: '#main',
      place: 'center',
      title: 'This is you',
      text: inputMode === 'camera'
        ? 'Pinch a coloured ball with your right hand and move it around your head.'
        : 'Drag a coloured ball to move a sound around your head. The wheel brings it nearer or farther.',
    },
    { target: '#rail', place: 'right', title: 'Five tools', text: 'Each one changes the sound you picked or the room: Sounds, Move, Mix, Room and Lights.' },
    { target: '#btnWatch', place: 'below', title: 'Sit back and watch', text: 'Press F to fill the screen with the room and let it move to the music. Esc leaves.' },
  ];
}

/** Should the tour start now? Pure, so the rules are tested. */
export function shouldShowTour({ seen, studyRunning, immersive, headIntroActive }) {
  return !seen && !studyRunning && !immersive && !headIntroActive;
}

export const tourSeen = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
const markSeen = () => { try { localStorage.setItem(KEY, '1'); } catch { /* ignore */ } };

export function createTour({ store, hostEl = document.body }) {
  let step = -1;
  let steps = [];
  let hl = null;

  const title = h('b', { class: 'tour-title' });
  const text = h('p', { class: 'tour-text' });
  const count = h('span', { class: 'tour-count' });
  const next = h('button', { class: 'btn primary', type: 'button' });
  const skip = h('button', { class: 'btn ghost', type: 'button', text: 'Skip' });
  const card = h('div', { class: 'tour', role: 'dialog', 'aria-label': 'Quick tour', hidden: true }, count, title, text, h('div', { class: 'tour-actions' }, skip, next));
  hostEl.append(card);

  function place(el, p) {
    const r = el.getBoundingClientRect();
    const w = card.offsetWidth || 320;
    const hgt = card.offsetHeight || 140;
    let left;
    let top;
    if (p === 'right') { left = r.right + 14; top = r.top + 16; }
    else if (p === 'below') { left = r.right - w; top = r.bottom + 14; }
    else { left = r.left + (r.width - w) / 2; top = r.top + 40; }
    left = Math.max(12, Math.min(left, innerWidth - w - 12));
    top = Math.max(12, Math.min(top, innerHeight - hgt - 12));
    card.style.left = `${left}px`;
    card.style.top = `${top}px`;
  }

  function show(i) {
    hl?.classList.remove('tour-hl');
    step = i;
    const s = steps[i];
    const el = document.querySelector(s.target);
    hl = el;
    if (s.target !== '#main') el?.classList.add('tour-hl');
    title.textContent = s.title;
    text.textContent = s.text;
    count.textContent = `${i + 1} of ${steps.length}`;
    next.textContent = i === steps.length - 1 ? 'Got it' : 'Next';
    card.hidden = false;
    if (el) place(el, s.place);
    next.focus({ preventScroll: true });
  }
  function end() {
    hl?.classList.remove('tour-hl');
    hl = null;
    card.hidden = true;
    step = -1;
    markSeen();
    window.removeEventListener('keydown', onKey, true);
  }
  function onKey(e) {
    if (e.key === 'Escape') { e.stopPropagation(); end(); }
  }
  next.addEventListener('click', () => (step >= steps.length - 1 ? end() : show(step + 1)));
  skip.addEventListener('click', end);

  return {
    get active() { return step >= 0; },
    /** Starts from the first tip. `force` replays it even if it was seen before. */
    start({ force = false, headIntroActive = false } = {}) {
      const st = store.state;
      if (!force && !shouldShowTour({ seen: tourSeen(), studyRunning: !!st.study.running, immersive: st.immersive || st.watch, headIntroActive })) return false;
      if (step >= 0) return false;
      steps = tourSteps(st.inputMode);
      window.addEventListener('keydown', onKey, true);
      show(0);
      return true;
    },
  };
}
