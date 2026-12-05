// The tool rail and its panels (UX_PLAN.md §3.2): five icon tools, one open at a time.
// It also stands in for the old settings-drawer pages, so the DJ features keep calling `addPage(id, label)`:
// each old page now lands inside the tool it belongs to.
import { icon } from './icons.js';

/** Old drawer page → the tool it moved into. */
export const PAGE_TOOL = { motion: 'move', mixer: 'mix', room: 'room', visuals: 'lights' };

export const TOOLS = [
  { id: 'sounds', label: 'Sounds', icon: 'sounds', tip: 'Your sounds: pick one to change it (Alt+1)' },
  { id: 'move', label: 'Move', icon: 'move', tip: 'Make sounds travel around you (Alt+2, G)' },
  { id: 'mix', label: 'Mix', icon: 'mix', tip: 'EQ, kills, filter and echo for the whole song (Alt+3, P)' },
  { id: 'room', label: 'Room', icon: 'room', tip: 'Where you are: club, lake or hall (Alt+4, N)' },
  { id: 'lights', label: 'Lights', icon: 'lights', tip: 'How the room reacts to the music (Alt+5)' },
];

const KEY = 'gsam.tool';

export function createToolPanels({ railEl, panelEl, appEl }) {
  const buttons = new Map();
  const sections = new Map();
  for (const t of TOOLS) {
    const b = document.createElement('button');
    b.className = 'rail-btn';
    b.type = 'button';
    b.dataset.tool = t.id;
    b.title = t.tip;
    b.setAttribute('aria-pressed', 'false');
    const label = document.createElement('span');
    label.textContent = t.label;
    b.append(icon(t.icon, 24), label);
    railEl.append(b);
    buttons.set(t.id, b);
  }
  for (const s of panelEl.querySelectorAll('.tool')) sections.set(s.dataset.tool, s);

  let current = null; // null = panel closed
  const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };

  function open(id) {
    if (id !== null && !sections.has(id)) return;
    current = id;
    for (const [tid, b] of buttons) {
      b.classList.toggle('active', tid === id);
      b.setAttribute('aria-pressed', String(tid === id));
    }
    for (const [tid, s] of sections) s.hidden = tid !== id;
    appEl.dataset.tool = id ?? '';
    panelEl.hidden = id === null;
    try { localStorage.setItem(KEY, id ?? ''); } catch { /* ignore */ }
  }
  railEl.addEventListener('click', (e) => {
    const b = e.target.closest('.rail-btn');
    if (!b) return;
    open(current === b.dataset.tool ? null : b.dataset.tool); // clicking the open tool again folds the panel away
  });
  const first = read();
  open(first === '' ? null : sections.has(first) ? first : 'sounds');

  return {
    open,
    get current() { return current; },
    /** The old drawer API: returns the element the feature fills. */
    addPage(id) {
      const tool = PAGE_TOOL[id] ?? 'mix';
      const host = sections.get(tool).querySelector('.tool-body');
      const page = document.createElement('div');
      page.className = 'tool-page';
      page.dataset.page = id;
      host.append(page);
      return page;
    },
    has: (id) => !!sections.get(PAGE_TOOL[id])?.querySelector(`[data-page="${id}"]`),
    /** Shows the tool a page lives in. */
    activate(id) { open(PAGE_TOOL[id] ?? id); },
    isClosed: () => current === null,
    /** Study runs lock the tools that change the sound or the picture. */
    setLocked(on) {
      for (const id of ['move', 'mix', 'lights']) {
        const sec = sections.get(id);
        sec.classList.toggle('dj-locked', on);
        sec.querySelector('.tool-body').toggleAttribute('inert', on);
        buttons.get(id).classList.toggle('locked', on);
      }
    },
  };
}
