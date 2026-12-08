// The first-run tour (UX_PLAN.md §7): six short tips (terse: the studio explains itself through labels and ?), each pointing at the part of the screen it is about.
// Shown once after Start, skippable with the Skip button or Esc (the rest of the screen is blurred and dimmed around the tip), never during a study run. Replayable from Setup → Help and access.
import { h } from './dom.js';

const KEY = 'gsam.tour';

/** The three steps. `target` is a CSS selector; `place` is where the card sits relative to it. Pure data. */
export function tourSteps(inputMode) {
  return [
    {
      target: '#main',
      place: 'center',
      // the bright window is the main view only: the small second view, the camera preview and the bubbles stay dimmed
      dim: ['.main[data-view="3d"] #stageWrap', '.main[data-view="stage"] #sceneWrap', '#camCard', '#toneBubble', '#btnSettings'],
      title: 'The stage',
      text: inputMode === 'camera'
        ? 'You are in the centre. Pinch a coloured ball with your right hand and move it to place the sound.'
        : 'You are in the centre. Drag a ball left, right, up or down to place it. The wheel sets its distance.',
    },
    { target: '#rail', place: 'right', title: 'Tools', text: 'Sounds, Move, Mix and Scene. Pick a sound, then shape it.' },
    { target: '#btnLiveCta', place: 'below', title: 'Spotify and YouTube', text: 'Open either in another tab, then press Play here. Its music plays around you in 3D.' },
    { target: '#toneBubble', place: 'left', title: 'Tone', text: 'Hover to open. Shape the picked sound: bass, treble, reverb and more.' },
    { target: '#btnSettings', place: 'left', title: 'Setup', text: 'Choose camera or mouse, sound output and the look. Replay this tour here.' },
    { target: '#btnWatch', place: 'below', title: 'Watch mode', text: 'F fills the screen with the room. Esc leaves.' },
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
  const skip = h('button', { class: 'btn', type: 'button', text: 'Skip tour' });
  const next = h('button', { class: 'btn primary', type: 'button' });
  const card = h('div', { class: 'tour', role: 'dialog', 'aria-label': 'Quick tour', hidden: true }, count, title, text, h('div', { class: 'tour-actions' }, skip, next));
  const veil = h('div', { class: 'tour-veil', hidden: true, 'aria-hidden': 'true' });
  hostEl.append(veil, card);

  /**
   * Blur and dim everything except a window around the tip's target. `dimSel`: things inside that window that
   * should stay dimmed (each is cut to the window, so the even-odd fill puts the veil back over exactly that part).
   */
  function spotlight(el, dimSel = []) {
    if (!el) { veil.style.clipPath = 'none'; return; }
    const r = el.getBoundingClientRect();
    const pad = 8;
    const x1 = Math.max(0, r.left - pad), y1 = Math.max(0, r.top - pad);
    const x2 = Math.min(innerWidth, r.right + pad), y2 = Math.min(innerHeight, r.bottom + pad);
    const rect = (a, b, c, d) => `${a}px ${b}px, ${a}px ${d}px, ${c}px ${d}px, ${c}px ${b}px, ${a}px ${b}px`;
    const patches = [];
    for (const sel of dimSel) {
      for (const d of document.querySelectorAll(sel)) {
        const q = d.getBoundingClientRect();
        if (!q.width || !q.height || getComputedStyle(d).display === 'none') continue;
        const a = Math.max(x1, q.left), b = Math.max(y1, q.top), c = Math.min(x2, q.right), e = Math.min(y2, q.bottom);
        if (c > a && e > b) patches.push(`${rect(a, b, c, e)}, ${x1}px ${y1}px`); // back to the window's corner, so the bridge lines cancel
      }
    }
    veil.style.clipPath = `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${[rect(x1, y1, x2, y2), ...patches].join(', ')})`;
  }

  function place(el, p) {
    const r = el.getBoundingClientRect();
    const w = card.offsetWidth || 320;
    const hgt = card.offsetHeight || 140;
    let left;
    let top;
    if (p === 'right') { left = r.right + 14; top = r.top + 16; }
    else if (p === 'left') { left = r.left - w - 14; top = r.top + r.height / 2 - hgt / 2; }
    else if (p === 'below') { left = r.right - w; top = r.bottom + 14; }
    else { left = r.left + (r.width - w) / 2; top = r.top + 40; }
    left = Math.max(12, Math.min(left, innerWidth - w - 12));
    top = Math.max(12, Math.min(top, innerHeight - hgt - 12));
    card.style.left = `${left}px`;
    card.style.top = `${top}px`;
  }


  function show(i) {
    const moving = step >= 0 && !card.hidden;
    hl?.classList.remove('tour-hl');
    step = i;
    const s = steps[i];
    const el = document.querySelector(s.target);
    hl = el;
    if (s.target !== '#main') el?.classList.add('tour-hl');
    title.textContent = s.title;
    text.textContent = s.text;
    count.textContent = `${String(i + 1).padStart(2, '0')} / ${String(steps.length).padStart(2, '0')}`;
    next.textContent = i === steps.length - 1 ? 'Done' : 'Next';
    card.hidden = false;
    veil.hidden = false;
    card.classList.toggle('travel', moving);
    if (el) place(el, s.place);
    spotlight(el, s.dim);
    if (moving) {
      card.classList.remove('wobble'); void card.offsetWidth; card.classList.add('wobble');
    }
    next.focus({ preventScroll: true });
  }
  function end() {
    hl?.classList.remove('tour-hl');
    hl = null;
    card.hidden = true;
    veil.hidden = true;
    step = -1;
    markSeen();
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('resize', onResize);
  }
  // Esc skips the tour, and is swallowed so it does not also close something behind it
  function onKey(e) {
    if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); end(); }
  }
  function onResize() { if (step >= 0) { const el = document.querySelector(steps[step].target); if (el) place(el, steps[step].place); spotlight(el, steps[step].dim); } }
  skip.addEventListener('click', end);
  next.addEventListener('click', () => (step >= steps.length - 1 ? end() : show(step + 1)));

  return {
    get active() { return step >= 0; },
    /** Starts from the first tip. `force` replays it even if it was seen before. */
    start({ force = false, headIntroActive = false } = {}) {
      const st = store.state;
      if (!force && !shouldShowTour({ seen: tourSeen(), studyRunning: !!st.study.running, immersive: st.immersive || st.watch, headIntroActive })) return false;
      if (step >= 0) return false;
      steps = tourSteps(st.inputMode);
      window.addEventListener('keydown', onKey, true);
      window.addEventListener('resize', onResize);
      show(0);
      return true;
    },
  };
}
