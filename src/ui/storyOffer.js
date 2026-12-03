/**
 * The card that offers "First Night" the first time someone steps inside.
 * `ask()` resolves true (Begin) or false (Not now, or Esc). Same look and keyboard handling as the entry card.
 */
export function createStoryOffer(root = document.body) {
  let open = null;
  return {
    ask() {
      if (open) return open;
      const wrap = document.createElement('div');
      wrap.className = 'overlay-help';
      wrap.setAttribute('role', 'dialog');
      wrap.setAttribute('aria-modal', 'true');
      wrap.setAttribute('aria-labelledby', 'storyOfferTitle');
      wrap.innerHTML = `
        <div class="help-card">
          <h2 id="storyOfferTitle">First Night</h2>
          <p>A 90-second guided piece by a quiet lake at night. You will turn to find a few sounds, then the music arrives and the sounds are yours to move. Headphones on.</p>
          <p style="color:var(--muted)">Press Esc at any time to skip it. You can play it again from Settings.</p>
          <div style="display:flex;gap:10px;margin-top:14px">
            <button class="btn primary" data-go="1">Begin</button>
            <button class="btn ghost" data-go="">Not now</button>
          </div>
        </div>`;
      root.appendChild(wrap);
      const prevFocus = document.activeElement;
      wrap.querySelector('[data-go="1"]')?.focus();
      open = new Promise((resolve) => {
        const done = (go) => {
          wrap.remove();
          window.removeEventListener('keydown', onKey, true);
          open = null;
          prevFocus?.focus?.();
          resolve(!!go);
        };
        const onKey = (e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            done(false);
          } else if (e.key !== 'Tab' && e.key !== 'Enter' && e.key.length === 1) {
            e.stopPropagation(); // keep app shortcuts quiet while the card is open
          }
        };
        window.addEventListener('keydown', onKey, true);
        wrap.addEventListener('click', (e) => {
          const b = e.target.closest('[data-go]');
          if (b) done(b.dataset.go === '1');
        });
      });
      return open;
    },
  };
}
