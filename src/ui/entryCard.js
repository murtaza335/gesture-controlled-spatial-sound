import { ENTRY_MODES, ENTRY_STORAGE_KEY, normalizeEntry } from '../mapping/entryMode.js';

/**
 * The card shown when immersive mode starts. `ask()` resolves with 'head' | 'hands' | 'mouse', or null if closed (Esc).
 * It remembers the last choice and focuses it, so Enter repeats it.
 */
export function createEntryCard(root = document.body) {
  let open = null;
  return {
    ask() {
      if (open) return open;
      let last = 'mouse';
      try { last = normalizeEntry(localStorage.getItem(ENTRY_STORAGE_KEY)); } catch { /* storage unavailable */ }
      const wrap = document.createElement('div');
      wrap.className = 'overlay-help';
      wrap.setAttribute('role', 'dialog');
      wrap.setAttribute('aria-modal', 'true');
      wrap.setAttribute('aria-labelledby', 'entryTitle');
      wrap.innerHTML = `
        <div class="help-card">
          <h2 id="entryTitle">Step inside</h2>
          <p>Put on headphones: the sound is placed all around you. How do you want to look and grab?</p>
          <div class="entry-modes" style="display:flex;flex-direction:column;gap:10px;margin:14px 0">
            ${ENTRY_MODES.map((m) => `<button class="btn" data-mode="${m.id}" style="text-align:left;padding:12px 14px"><strong>${m.label}</strong><br><span style="color:var(--muted)">${m.text}</span></button>`).join('')}
          </div>
          <button class="btn close" data-mode="" aria-label="Cancel">✕</button>
        </div>`;
      root.appendChild(wrap);
      const prevFocus = document.activeElement;
      wrap.querySelector(`[data-mode="${last}"]`)?.focus();
      open = new Promise((resolve) => {
        const done = (mode) => {
          wrap.remove();
          window.removeEventListener('keydown', onKey, true);
          open = null;
          prevFocus?.focus?.();
          if (mode) {
            try { localStorage.setItem(ENTRY_STORAGE_KEY, mode); } catch { /* storage unavailable */ }
          }
          resolve(mode || null);
        };
        const onKey = (e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            done(null);
          } else if (e.key.length === 1 || e.key === 'Tab') {
            if (e.key === 'Tab') return; // let the browser move focus between the buttons
            e.stopPropagation(); // keep app shortcuts quiet while the card is open
          }
        };
        window.addEventListener('keydown', onKey, true);
        wrap.addEventListener('click', (e) => {
          const b = e.target.closest('[data-mode]');
          if (b) done(b.dataset.mode);
        });
      });
      return open;
    },
  };
}
