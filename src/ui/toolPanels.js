// The tool rail and its panels (UX_PLAN.md §3.2): four icon tools, one open at a time.
// It also stands in for the old settings-drawer pages, so the DJ features keep calling `addPage(id, label)`:
// each old page now lands inside the tool (and, for Scene, the section) it belongs to.
import { icon } from './icons.js';

/** Old drawer page → the tool it moved into. Room and Lights are now the two sections of Scene. */
export const PAGE_TOOL = { motion: 'move', mixer: 'mix', room: 'scene', roomLights: 'scene', visuals: 'scene' };
/** Pages that live in one section of a tool → that section (a `.tool-body[data-section]`). */
export const PAGE_SECTION = { room: 'room', roomLights: 'lights', visuals: 'lights' };
/** Pages that go first in their section instead of after the ones already there. */
const PAGE_FIRST = new Set(['roomLights']);
/** Tools that were merged away: a saved choice or a caller asking for one opens what replaced it. */
const TOOL_ALIAS = { room: 'scene', lights: 'scene' };

export const TOOLS = [
  { id: 'sounds', label: 'Sounds', icon: 'sounds', tip: 'Your sounds: pick one to change it (Alt+1)' },
  { id: 'move', label: 'Move', icon: 'move', tip: 'Make sounds travel around you (Alt+2, G)' },
  { id: 'mix', label: 'Mix', icon: 'mix', tip: 'EQ, kills, filter and echo for the whole song (Alt+3, P)' },
  { id: 'scene', label: 'Scene', icon: 'room', tip: 'Where you are and how the room lights up with the music (Alt+4, N)' },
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
  const resolve = (id) => (id === null ? null : TOOL_ALIAS[id] ?? id);
  /** The element a page lives in: its section's body when the tool has sections, else the tool's body. */
  const hostFor = (id) => {
    const tool = sections.get(PAGE_TOOL[id] ?? 'mix');
    const sec = PAGE_SECTION[id];
    return (sec && tool.querySelector(`.tool-body[data-section="${sec}"]`)) || tool.querySelector('.tool-body');
  };

  function open(id) {
    id = resolve(id);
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
  const first = resolve(read());
  open(first === '' ? null : sections.has(first) ? first : 'sounds');

  return {
    open,
    get current() { return current; },
    /** The old drawer API: returns the element the feature fills. */
    addPage(id) {
      const host = hostFor(id);
      const page = document.createElement('div');
      page.className = 'tool-page';
      page.dataset.page = id;
      if (PAGE_FIRST.has(id)) host.prepend(page);
      else host.append(page);
      return page;
    },
    has: (id) => !!hostFor(id)?.querySelector(`[data-page="${id}"]`),
    /** Shows the tool a page lives in, scrolled to the page's section. */
    activate(id) {
      open(PAGE_TOOL[id] ?? id);
      const sec = PAGE_SECTION[id] ?? (TOOL_ALIAS[id] ? id : null); // e.g. 'visuals' or the old 'lights' tool id
      sections.get(current)?.querySelector(`.scene-sec[data-section="${sec}"]`)?.scrollIntoView({ block: 'start' });
    },
    isClosed: () => current === null,
    /**
     * Study runs lock the tools that change the sound or the picture: Move, Mix, and the Lights
     * section of Scene (the visuals pages). Room, and the room-lights sliders, stay usable as before.
     */
    setLocked(on) {
      for (const id of ['move', 'mix']) {
        const sec = sections.get(id);
        sec.classList.toggle('dj-locked', on);
        sec.querySelector('.tool-body').toggleAttribute('inert', on);
        buttons.get(id).classList.toggle('locked', on);
      }
      const lights = sections.get('scene').querySelector('.scene-sec[data-section="lights"]');
      lights.classList.toggle('dj-locked', on);
      for (const p of lights.querySelectorAll('.tool-page[data-page="visuals"]')) p.toggleAttribute('inert', on);
      buttons.get('scene').classList.toggle('locked', on);
    },
  };
}
