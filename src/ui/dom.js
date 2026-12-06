// Tiny helpers for building the DJ panels. They reuse the app's existing look (.toggle, .btn, range sliders)
// and every control is a real <button>/<input>, so keyboard and screen readers keep working.

let uid = 0;

/** h('div', { class: 'x', onclick: fn }, child, 'text') */
export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
}

const fillOf = (v, min, max) => `${Math.round(((v - min) / (max - min || 1)) * 100)}%`;

/**
 * A labelled range slider. `onInput(v)` fires while dragging. Double-click resets to `reset` when given.
 * Returns { el, set(v), get() }.
 */
export function slider({ label, min, max, step = 0.01, value, fmt = (v) => String(v), onInput, onCommit, reset, title, cls = '' }) {
  const id = `dj-sl-${++uid}`;
  const input = h('input', { id, type: 'range', min, max, step, 'aria-label': label });
  const out = h('output', { for: id });
  const row = h('div', { class: `sl dj-sl ${cls}`.trim(), title }, h('label', { for: id, text: label }), input, out);
  const paint = () => {
    const v = Number(input.value);
    input.style.setProperty('--fill', fillOf(v, min, max));
    out.textContent = fmt(v);
  };
  input.addEventListener('input', () => { paint(); onInput?.(Number(input.value)); });
  input.addEventListener('change', () => onCommit?.(Number(input.value)));
  if (reset !== undefined) input.addEventListener('dblclick', () => { input.value = reset; paint(); onInput?.(reset); onCommit?.(reset); });
  input.value = value ?? min;
  paint();
  return {
    el: row,
    input,
    set(v) { if (Number(input.value) !== v && document.activeElement !== input) { input.value = v; } paint(); },
    get: () => Number(input.value),
  };
}

/** An on/off switch in the app's existing .toggle style. Returns { el, set(on), get() }. */
export function toggle({ label, on = false, onChange, title, kbd }) {
  const btn = h('button', { class: 'toggle', type: 'button', 'aria-pressed': String(!!on), title }, h('span', { class: 'knob' }), h('span', { text: label }), kbd ? h('kbd', { text: kbd }) : null);
  btn.classList.toggle('on', !!on);
  const set = (v) => { btn.classList.toggle('on', v); btn.setAttribute('aria-pressed', String(v)); };
  btn.addEventListener('click', () => {
    const v = btn.getAttribute('aria-pressed') !== 'true';
    set(v);
    onChange?.(v);
  });
  return { el: btn, set, get: () => btn.getAttribute('aria-pressed') === 'true', btn };
}

/** A row of buttons where one is chosen. options: [{ id, label, title }]. Returns { el, set(id), get() }. */
export function chips({ options, value, onChange, label, cls = '' }) {
  const wrap = h('div', { class: `dj-chips ${cls}`.trim(), role: 'group', 'aria-label': label });
  const btns = options.map((o) => {
    const b = h('button', { class: 'dj-chip', type: 'button', title: o.title, 'data-id': o.id, text: o.label });
    b.addEventListener('click', () => { set(o.id); onChange?.(o.id); });
    wrap.append(b);
    return b;
  });
  let cur = value;
  function set(id) {
    cur = id;
    for (const b of btns) {
      const on = b.dataset.id === String(id);
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    }
  }
  set(value);
  return { el: wrap, set, get: () => cur };
}

/** A small push button. */
export function button({ label, onClick, title, cls = '', ariaLabel }) {
  return h('button', { class: `btn sm-text ${cls}`.trim(), type: 'button', title, 'aria-label': ariaLabel, onclick: onClick, text: label });
}

/** A colour picker with a label. Returns { el, set(hex), get() }. */
export function colorInput({ label, value, onInput }) {
  const input = h('input', { type: 'color', value, 'aria-label': label });
  input.addEventListener('input', () => onInput?.(input.value));
  return { el: h('label', { class: 'dj-color' }, h('span', { text: label }), input), set(v) { input.value = v; }, get: () => input.value };
}

/** A titled group, in the same look as the settings drawer's groups. */
export function group(title, note, ...kids) {
  return h('div', { class: 'group' }, h('div', { class: 'group-label' }, title, note ? h('span', { class: 'muted', text: note }) : null), ...kids);
}

/** A control with a small label on its left (chips, a row of buttons…), e.g. field('Smoothing', chips.el). */
export function field(label, control) {
  return h('div', { class: 'dj-grid field' }, h('span', { class: 'dj-label', text: label }), control);
}

const FOLD_KEY = 'gsam.fold.';
const readFold = (key) => { try { return localStorage.getItem(FOLD_KEY + key); } catch { return null; } };
const writeFold = (key, open) => { try { localStorage.setItem(FOLD_KEY + key, open ? '1' : '0'); } catch { /* ignore */ } };

/**
 * A collapsible section (native <details>, so it is a keyboard- and screen-reader-friendly disclosure).
 * `open` is the first-visit state; after that each fold remembers what the person left it at, by `key`.
 * Returns { el, open (get/set) }.
 */
export function fold(title, { key, open = true } = {}, ...kids) {
  const saved = key ? readFold(key) : null;
  const el = h('details', { class: 'fold', 'data-fold': key },
    h('summary', { class: 'fold-head' }, h('span', { class: 'fold-title', text: title })),
    h('div', { class: 'fold-body' }, ...kids));
  el.open = saved === null ? !!open : saved === '1';
  if (key) el.addEventListener('toggle', () => writeFold(key, el.open));
  return {
    el,
    get open() { return el.open; },
    set open(v) { el.open = !!v; },
  };
}
