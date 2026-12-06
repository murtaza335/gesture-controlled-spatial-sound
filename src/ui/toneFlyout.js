// The Tone panel as a flyout: a bubble on the right edge opens it on hover, it stays open while the pointer is on the
// bubble or the panel, and closes shortly after the pointer leaves. A click pins it open (touch and keyboard).
const CLOSE_MS = 220; // grace time so it does not snap shut while the pointer crosses the gap

export function createToneFlyout({ panelEl, bubbleEl, appEl }) {
  let open = false;
  let pinned = false;
  let timer = 0;
  const set = (on) => {
    open = on;
    appEl.classList.toggle('tone-open', on);
    if (on) document.dispatchEvent(new CustomEvent('flyout-open', { detail: 'tone' })); // Setup steps aside
    bubbleEl.setAttribute('aria-expanded', String(on));
  };
  const cancel = () => { clearTimeout(timer); timer = 0; };
  const later = () => { cancel(); timer = setTimeout(() => { if (!pinned) { set(false); } }, CLOSE_MS); };
  const mouse = (fn) => (e) => { if (e.pointerType !== 'touch') fn(e); };

  for (const el of [bubbleEl, panelEl]) {
    el.addEventListener('pointerenter', mouse(() => { cancel(); if (!open) set(true); }));
    el.addEventListener('pointerleave', mouse((e) => { if (e.buttons === 0) later(); })); // not while dragging a slider
  }
  // letting go of a slider outside the panel ends the drag: close then, if the pointer is not back inside
  document.addEventListener('pointerup', mouse(() => {
    if (open && !pinned && !bubbleEl.matches(':hover') && !panelEl.matches(':hover')) later();
  }));
  bubbleEl.addEventListener('click', () => {
    if (open && pinned) { pinned = false; set(false); } else { pinned = true; set(true); }
  });
  appEl.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) { pinned = false; set(false); } });
  document.addEventListener('flyout-open', (e) => { if (e.detail !== 'tone' && open) { pinned = false; set(false); } });
  set(false);
  return { get open() { return open; } };
}
