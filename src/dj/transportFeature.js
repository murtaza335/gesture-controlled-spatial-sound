// Deck: play/pause, skip, timeline, speed and A–B loop (DJ_PLAN.md D1). The clock itself lives in audio/transport.js
// and the engine; this is only the controls and the glue.
import { h, slider, button } from '../ui/dom.js';
import { formatTime } from '../audio/transport.js';
import { CONFIG } from '../config.js';
import { fmt } from '../ui/format.js';

const D = CONFIG.DJ;

export function transportFeature() {
  let dj;
  let engine;
  const els = {};
  let dragging = false;
  let loopA = null;
  let loopB = null;
  let loopOn = false;
  let speedCtl;

  const dur = () => engine.duration;

  function applySpeed() {
    engine.setSpeed(dj.active.speed);
    speedCtl?.set(dj.settings.speed);
  }

  function skip(delta) {
    if (dj.locked) return dj.ui.toast('The deck is locked during study runs', { warn: true, ms: 1500 });
    const d = dur();
    if (!d) return;
    engine.seek((((engine.position() + delta) % d) + d) % d);
    dj.ui.toast(`${delta > 0 ? '+' : '−'}${Math.abs(delta)} s`, { ms: 700, tip: 'skip' });
  }

  function nudgeSpeed(dir) {
    if (dj.locked) return dj.ui.toast('The deck is locked during study runs', { warn: true, ms: 1500 });
    const v = Math.round((dj.settings.speed + dir * 0.05) * 100) / 100;
    dj.set({ speed: v });
    dj.ui.toast(`Speed ${fmt.x(dj.settings.speed)}`, { ms: 800, tip: 'speed' });
  }

  /** Pushes A/B to the engine as a loop (or removes it). */
  function syncLoop() {
    if (loopOn && loopA != null && loopB != null) {
      if (!engine.setLoop(loopA, loopB)) {
        loopOn = false;
        engine.clearLoop();
        dj.ui.toast('A–B must be at least 0.25 s', { warn: true, ms: 2000 });
      }
    } else {
      engine.clearLoop();
    }
    paintLoop();
  }

  function paintLoop() {
    const d = dur() || 1;
    const lo = loopA != null && loopB != null ? Math.min(loopA, loopB) : loopA ?? loopB;
    const hi = loopA != null && loopB != null ? Math.max(loopA, loopB) : null;
    els.track.style.setProperty('--la', lo != null ? `${(lo / d) * 100}%` : '-10%');
    els.track.style.setProperty('--lb', hi != null ? `${(hi / d) * 100}%` : lo != null ? `${(lo / d) * 100}%` : '-10%');
    els.track.classList.toggle('looping', loopOn && hi != null);
    els.btnA.classList.toggle('set', loopA != null);
    els.btnB.classList.toggle('set', loopB != null);
    els.btnLoop.classList.toggle('on', loopOn);
    els.btnLoop.setAttribute('aria-pressed', String(loopOn));
    els.btnClear.disabled = loopA == null && loopB == null;
  }

  function resetLoop() {
    loopA = loopB = null;
    loopOn = false;
    engine.clearLoop();
    paintLoop();
  }

  return {
    id: 'transport',
    skip,
    nudgeSpeed,

    init(d) {
      dj = d;
      engine = d.engine;
      const row = d.deck.rows.transport;

      // Play / pause is the top bar's own button (#btnPlay); this only adds the rest. Times are mono and tabular so
      // the row does not jitter as the seconds change.
      els.back = button({ label: '−10', title: 'Back 10 s  J', onClick: () => skip(-D.SKIP_S), cls: 'deck-skip', ariaLabel: 'Back 10 seconds' });
      els.fwd = button({ label: '+10', title: 'Forward 10 s  K', onClick: () => skip(D.SKIP_S), cls: 'deck-skip', ariaLabel: 'Forward 10 seconds' });
      els.now = h('span', { class: 'deck-time', text: '0:00' });
      els.total = h('span', { class: 'deck-time dim', text: '0:00' });
      els.line = h('input', { type: 'range', min: 0, max: 1000, step: 1, value: 0, class: 'deck-line', 'aria-label': 'Position in the track' });
      els.track = h('div', { class: 'deck-track' }, els.line);

      els.line.addEventListener('pointerdown', () => { dragging = true; });
      els.line.addEventListener('input', () => {
        dragging = true;
        els.line.style.setProperty('--fill', `${Number(els.line.value) / 10}%`);
        els.now.textContent = formatTime((Number(els.line.value) / 1000) * dur()); // only the time while dragging; the jump is on release
      });
      els.line.addEventListener('change', () => {
        dragging = false;
        if (!dj.locked) engine.seek((Number(els.line.value) / 1000) * dur());
      });
      window.addEventListener('pointerup', () => { dragging = false; });

      els.btnA = button({ label: 'A', title: 'Loop start: here', onClick: () => { loopA = engine.position(); syncLoop(); }, cls: 'deck-ab' });
      els.btnB = button({ label: 'B', title: 'Loop end: here', onClick: () => { loopB = engine.position(); if (loopA != null) loopOn = true; syncLoop(); }, cls: 'deck-ab' });
      els.btnLoop = h('button', { class: 'btn deck-loop', type: 'button', 'aria-pressed': 'false', title: 'Loop A–B', text: 'Loop', onclick: () => {
        if (loopA == null || loopB == null) return dj.ui.toast('Set A and B first', { warn: true, ms: 1600 });
        loopOn = !loopOn;
        syncLoop();
      } });
      els.btnClear = button({ label: '×', title: 'Clear A and B', onClick: resetLoop, cls: 'deck-ab', ariaLabel: 'Clear loop points' });

      row.append(els.back, els.fwd, els.now, els.track, els.total, h('span', { class: 'deck-loopbox' }, els.btnA, els.btnB, els.btnLoop, els.btnClear));

      speedCtl = slider({
        label: 'Speed', min: D.SPEED.MIN, max: D.SPEED.MAX, step: D.SPEED.STEP, value: 1, reset: 1,
        fmt: fmt.x,
        cls: 'deck-speed',
        title: 'Speed, pitch follows (tape-style). Double-click for 1.00×.  < >',
        onInput: (v) => dj.set({ speed: v }),
      });
      d.deck.rows.knobs.append(speedCtl.el);
      paintLoop();
    },

    onSettings() { applySpeed(); },
    onLock(locked) {
      applySpeed(); // a study run plays at normal speed, and the loop is dropped
      if (locked) { loopOn = false; engine.clearLoop(); paintLoop(); }
    },
    onTrack() {
      resetLoop();
      applySpeed();
    },

    update() {
      engine.tickTransport();
      const d = dur();
      if (!d) return;
      const pos = engine.position();
      if (!dragging) {
        const v = Math.round((pos / d) * 1000);
        if (els.line.value !== String(v)) { // only on change: about every 1/1000 of the song, well under a pixel
          els.line.value = v;
          els.line.style.setProperty('--fill', `${v / 10}%`);
        }
        const t = formatTime(pos);
        if (els.now.textContent !== t) els.now.textContent = t;
      }
      const tot = formatTime(d);
      if (els.total.textContent !== tot) els.total.textContent = tot;
    },
  };
}
