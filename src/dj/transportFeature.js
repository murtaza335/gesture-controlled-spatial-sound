// Deck: play/pause, skip, timeline, speed and A–B loop (DJ_PLAN.md D1). The clock itself lives in audio/transport.js
// and the engine; this is only the controls and the glue.
import { h, slider, button } from '../ui/dom.js';
import { formatTime } from '../audio/transport.js';
import { CONFIG } from '../config.js';

const D = CONFIG.DJ;

export function transportFeature() {
  let dj;
  let engine;
  const els = {};
  let dragging = false;
  let loopA = null;
  let loopB = null;
  let loopOn = false;
  let lastPlaying = null;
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
    dj.ui.toast(`${delta > 0 ? '+' : '−'}${Math.abs(delta)} s`, { ms: 700 });
  }

  function nudgeSpeed(dir) {
    if (dj.locked) return dj.ui.toast('The deck is locked during study runs', { warn: true, ms: 1500 });
    const v = Math.round((dj.settings.speed + dir * 0.05) * 100) / 100;
    dj.set({ speed: v });
    dj.ui.toast(`Speed ${dj.settings.speed.toFixed(2)}×`, { ms: 800 });
  }

  /** Pushes A/B to the engine as a loop (or removes it). */
  function syncLoop() {
    if (loopOn && loopA != null && loopB != null) {
      if (!engine.setLoop(loopA, loopB)) {
        loopOn = false;
        engine.clearLoop();
        dj.ui.toast('The loop needs at least a quarter of a second between A and B', { warn: true, ms: 2200 });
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

      els.play = h('button', { class: 'btn deck-play', type: 'button', 'aria-label': 'Play or pause', title: 'Play / pause (Space)', onclick: () => dj.actions.togglePlay(), text: '❚❚' });
      els.back = button({ label: '−10 s', title: 'Back 10 seconds (J)', onClick: () => skip(-D.SKIP_S), cls: 'deck-skip' });
      els.fwd = button({ label: '+10 s', title: 'Forward 10 seconds (K)', onClick: () => skip(D.SKIP_S), cls: 'deck-skip' });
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
      els.btnLoop = h('button', { class: 'btn sm-text deck-loop', type: 'button', 'aria-pressed': 'false', title: 'Repeat the part between A and B', text: '⟳ Loop', onclick: () => {
        if (loopA == null || loopB == null) return dj.ui.toast('Press A and B at two points in the song first', { warn: true, ms: 2200 });
        loopOn = !loopOn;
        syncLoop();
      } });
      els.btnClear = button({ label: '✕', title: 'Clear the loop points', onClick: resetLoop, cls: 'deck-ab', ariaLabel: 'Clear loop points' });

      row.append(els.back, els.play, els.fwd, els.now, els.track, els.total, h('span', { class: 'deck-loopbox' }, els.btnA, els.btnB, els.btnLoop, els.btnClear));

      speedCtl = slider({
        label: 'Speed', min: D.SPEED.MIN, max: D.SPEED.MAX, step: D.SPEED.STEP, value: 1, reset: 1,
        fmt: (v) => `${v.toFixed(2)}×`,
        title: 'Plays faster or slower, and the pitch follows, like a record player. Double-click to reset.',
        onInput: (v) => dj.set({ speed: v }),
      });
      d.deck.rows.knobs.append(speedCtl.el, button({ label: '1×', title: 'Back to normal speed', onClick: () => dj.set({ speed: 1 }), cls: 'deck-ab' }));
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
      const playing = dj.store.state.playing;
      if (playing !== lastPlaying) {
        lastPlaying = playing;
        els.play.textContent = playing ? '❚❚' : '▶';
      }
      const d = dur();
      if (!d || dj.deck.el.hidden || dj.deck.el.classList.contains('collapsed')) return;
      const pos = engine.position();
      if (!dragging) {
        els.line.value = Math.round((pos / d) * 1000);
        els.line.style.setProperty('--fill', `${(pos / d) * 100}%`);
        const t = formatTime(pos);
        if (els.now.textContent !== t) els.now.textContent = t;
      }
      const tot = formatTime(d);
      if (els.total.textContent !== tot) els.total.textContent = tot;
    },
  };
}
