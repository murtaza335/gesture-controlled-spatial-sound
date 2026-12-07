// Write-only-on-change helpers for per-frame UI code (PERF_PLAN.md P2.3).
// Each style, class or text write can make the browser recalculate styles, even when the value is the same,
// so per-frame code remembers what it last wrote and skips repeats.

const last = new WeakMap(); // element → Map(key → last value written)

function changed(el, key, value) {
  let m = last.get(el);
  if (!m) last.set(el, (m = new Map()));
  if (m.has(key) && m.get(key) === value) return false;
  m.set(key, value);
  return true;
}

/** `el.style.setProperty(name, value)`, only when `value` differs from the last one written here. */
export function setVar(el, name, value) {
  if (el && changed(el, `v:${name}`, value)) el.style.setProperty(name, value);
}

/** `el.classList.toggle(cls, on)`, only when `on` differs from the last one written here. */
export function setClass(el, cls, on) {
  on = !!on;
  if (el && changed(el, `c:${cls}`, on)) el.classList.toggle(cls, on);
}

/** `el.textContent = text`, only when `text` differs from the last one written here. */
export function setText(el, text) {
  if (el && changed(el, 't', text)) el.textContent = text;
}

/** `el.style[prop] = value`, only when `value` differs from the last one written here. */
export function setStyle(el, prop, value) {
  if (el && changed(el, `s:${prop}`, value)) el.style[prop] = value;
}
