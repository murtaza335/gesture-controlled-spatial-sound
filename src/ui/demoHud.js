import { CONFIG } from '../config.js';
import { positionLine, settingLine, spatialBanner } from './hudText.js';
import { setStyle } from './changeOnly.js';

const BANNER_MS = 2000;

/**
 * Large demo labels over the stage (RECORDING_PLAN.md §3).
 * `lastChange()` returns { key, value, t } for the last tone setting changed by gesture or slider.
 * Visible when switched on by hand, or automatically while recording.
 */
export function createDemoHud({ store, mount, lastChange }) {
  const root = document.createElement('div');
  root.className = 'demo-hud';
  root.hidden = true;
  root.setAttribute('aria-hidden', 'true');
  root.innerHTML = `
    <div class="dh-banner" hidden></div>
    <div class="dh-name"></div>
    <div class="dh-pos"></div>
    <div class="dh-set" hidden><span class="dh-set-label"></span><span class="dh-bar"><i></i></span><span class="dh-set-val"></span></div>`;
  mount.appendChild(root);
  const el = {
    banner: root.querySelector('.dh-banner'),
    name: root.querySelector('.dh-name'),
    pos: root.querySelector('.dh-pos'),
    set: root.querySelector('.dh-set'),
    setLabel: root.querySelector('.dh-set-label'),
    bar: root.querySelector('.dh-bar i'),
    setVal: root.querySelector('.dh-set-val'),
  };
  let manual = false;
  let bannerUntil = 0;
  let bannerText = '';
  let lastT = 0;
  const last = { name: '', pos: '', setLabel: '', setVal: '', bannerShown: false, setShown: false, bold: null };

  let prevSpatial = store.state.spatialMode;
  store.subscribe((s, patch) => {
    if ('spatialMode' in patch && s.spatialMode !== prevSpatial) {
      prevSpatial = s.spatialMode;
      bannerText = spatialBanner(s.spatialMode);
      bannerUntil = performance.now() + BANNER_MS;
    }
  });

  const text = (node, key, v) => {
    if (last[key] !== v) {
      last[key] = v;
      node.textContent = v;
    }
  };

  function active() {
    return manual || (CONFIG.RECORD.HUD_WHEN_RECORDING && store.state.recording.phase !== 'idle');
  }

  return {
    /** Current label text, for drawing the HUD onto a canvas (stage-only recording). */
    snapshot() {
      return {
        name: last.name,
        pos: last.pos,
        grabbed: !!last.bold,
        banner: last.bannerShown ? bannerText : '',
        setting: last.setShown ? { label: last.setLabel, value: last.setVal, t: lastT } : null,
      };
    },
    setManual(on) {
      manual = on;
    },
    get manual() {
      return manual;
    },
    update(now) {
      const on = active();
      if (root.hidden === on) root.hidden = !on;
      if (!on) return;
      const st = store.state;
      const src = st.sources.find((s) => s.id === (st.grabbedSourceId ?? st.focusedSourceId));
      if (src) {
        text(el.name, 'name', src.name.toUpperCase());
        text(el.pos, 'pos', positionLine(src));
        const grabbed = st.grabbedSourceId !== null;
        if (last.bold !== grabbed) {
          last.bold = grabbed;
          el.pos.classList.toggle('grabbed', grabbed);
        }
      }
      const ch = lastChange();
      const showSet = ch && ch.t > 0 && now - ch.t < CONFIG.RECORD.HUD_SETTING_FADE_MS;
      if (showSet) {
        const line = settingLine(ch.key, ch.value);
        text(el.setLabel, 'setLabel', line.label);
        text(el.setVal, 'setVal', line.text);
        lastT = Math.min(1, Math.max(0, line.t));
        setStyle(el.bar, 'transform', `scaleX(${lastT.toFixed(3)})`);
      }
      if (last.setShown !== !!showSet) {
        last.setShown = !!showSet;
        el.set.hidden = !showSet;
      }
      const showBanner = now < bannerUntil;
      if (last.bannerShown !== showBanner) {
        last.bannerShown = showBanner;
        el.banner.hidden = !showBanner;
      }
      if (showBanner) text(el.banner, 'banner', bannerText);
    },
  };
}
