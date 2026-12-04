// Adds pages to the existing settings drawer without touching ui.js. The drawer's own tab code only knows the tabs
// that existed when it started, so this keeps the highlight right for every tab, old or new.
import { h } from './dom.js';

export function createDjDrawer(drawerEl) {
  const nav = drawerEl.querySelector('.dr-tabs');
  const body = drawerEl.querySelector('.dr-body');
  const pages = new Map();

  function activate(name) {
    nav.querySelectorAll('.dr-tab').forEach((t) => {
      const on = t.dataset.tab === name;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', String(on));
    });
    body.querySelectorAll('.dr-sec').forEach((s) => { s.hidden = s.dataset.tab !== name; });
  }
  // runs after the drawer's own handler, so the final state is always consistent
  nav.addEventListener('click', (e) => {
    const t = e.target.closest('.dr-tab');
    if (t) activate(t.dataset.tab);
  });

  return {
    /** Adds a tab and an (initially hidden) page. Returns the page element to fill. */
    addPage(id, label) {
      if (pages.has(id)) return pages.get(id);
      nav.append(h('button', { class: 'dr-tab', role: 'tab', 'data-tab': id, 'aria-selected': 'false', text: label }));
      const page = h('section', { class: 'dr-sec', 'data-tab': id, role: 'tabpanel', hidden: true });
      body.append(page);
      pages.set(id, page);
      return page;
    },
    /** Greys out and disables every DJ page (study runs). */
    setLocked(on) {
      for (const page of pages.values()) {
        page.classList.toggle('dj-locked', on);
        page.toggleAttribute('inert', on);
      }
    },
    /** Shows a tab (the caller opens the drawer itself). */
    activate,
    has: (id) => pages.has(id),
    isClosed: () => drawerEl.hidden,
  };
}
