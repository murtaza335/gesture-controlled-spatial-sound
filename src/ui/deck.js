// The Deck: the dock of everyday controls along the bottom of the main view (DJ_PLAN.md §3).
// This file builds the dock itself; each feature adds its controls into `rows.transport` and `rows.knobs`.
import { h } from './dom.js';

const KEY = 'gsam.deckCollapsed';

export function createDeck(root) {
  const readCollapsed = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
  let collapsed = readCollapsed();

  const transport = h('div', { class: 'deck-row deck-transport' });
  const knobs = h('div', { class: 'deck-row deck-knobs' });
  const note = h('span', { class: 'deck-note', hidden: true, text: 'Locked during a study run, so results stay comparable' });
  const body = h('div', { class: 'deck-body', id: 'deckBody' }, transport, knobs);
  const toggleBtn = h('button', { class: 'deck-fold', type: 'button', 'aria-controls': 'deckBody', title: 'Show or hide the deck' });
  const head = h('div', { class: 'deck-head' }, h('span', { class: 'deck-title', text: 'Deck' }), note, toggleBtn);
  root.append(head, body);

  function paintFold() {
    root.classList.toggle('collapsed', collapsed);
    toggleBtn.textContent = collapsed ? '▴ Show' : '▾ Hide';
    toggleBtn.setAttribute('aria-expanded', String(!collapsed));
    body.hidden = collapsed;
  }
  toggleBtn.addEventListener('click', () => {
    collapsed = !collapsed;
    try { localStorage.setItem(KEY, collapsed ? '1' : '0'); } catch { /* ignore */ }
    paintFold();
  });
  paintFold();

  let locked = false;
  return {
    el: root,
    rows: { transport, knobs },
    show(on) { root.hidden = !on; },
    /** Greys the deck out and makes it unreachable (study runs). */
    setLocked(on) {
      if (on === locked) return;
      locked = on;
      root.classList.toggle('locked', on);
      body.toggleAttribute('inert', on);
      note.hidden = !on;
    },
    get locked() { return locked; },
  };
}
