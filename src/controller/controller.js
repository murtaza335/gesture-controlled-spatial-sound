import { CONFIG } from '../config.js';
import { handToSpherical, clamp } from '../mapping/handToAudio.js';
import { PARAMS, PARAM_KEYS } from '../audio/params.js';
import { hintFor } from '../ui/hintText.js';
import { rangeFor, clampPosition } from '../mapping/placement.js';
import { cursorToRoom } from '../mapping/handPlace.js';
import { scatterPosition, cloneName, nextCloneId, MAX_SOURCES } from '../audio/clones.js';

const PARAM_BY_FINGERS = Object.fromEntries(PARAM_KEYS.filter((k) => PARAMS[k].fingers).map((k) => [PARAMS[k].fingers, k]));

/**
 * Turns gesture events into state changes and audio calls.
 * The only module (besides main) that bridges gestures → store → engine.
 */
export function createController({ store, engine, stage, ui, actions, a11y, logger, getCamera = () => null }) {
  let grab = null; // { id, dAz, dEl, ratio }
  let adj = null; // { key, startValue, startY, tick }
  const lastParamLog = {}; // key → ms, throttle for param logging
  let lastNow = 0;
  const flash = { swipe: 0 }; // timestamps for momentary gesture highlights
  const bump = { t: 0 }; // last param change time (HUD pulse)
  const lastChange = { key: 'bass', value: 0, t: 0 }; // last tone setting changed (demo HUD)

  function sourceById(id) {
    return store.state.sources.find((s) => s.id === id);
  }

  function focus(id) {
    if (store.state.focusedSourceId !== id) store.set({ focusedSourceId: id });
  }

  function setHint(text, active = false) {
    if (store.state.hint !== text || store.state.hintActive !== active) store.set({ hint: text, hintActive: active });
  }

  /** Sources a tone change applies to. */
  function toneTargets() {
    const { sources, focusedSourceId, applyToneTo } = store.state;
    return applyToneTo === 'all' ? sources : sources.filter((s) => s.id === focusedSourceId);
  }

  /** Sets a tone parameter on the focused source (or all). Shared by gestures, sliders and keys. */
  function setParam(key, value, targets = toneTargets()) {
    const def = PARAMS[key];
    const v = clamp(value, def.min, def.max);
    for (const s of targets) {
      if (s.params[key] === v) continue;
      s.params[key] = v;
      engine.setSourceParam(s.id, key, v);
    }
    bump.t = performance.now();
    if (targets.length) Object.assign(lastChange, { key, value: v, t: bump.t });
    if (logger?.active && performance.now() - (lastParamLog[key] ?? 0) > 100) {
      lastParamLog[key] = performance.now();
      const f = targets[0];
      logger.log('param', { source_id: f?.id, param: key, value: Math.round(v * 100) / 100 });
    }
  }

  /** Placement limits right now: full circle inside the room, ±90° outside and in study runs. */
  function currentRange() {
    return rangeFor({ inside: !!store.state.head?.inside, study: !!store.state.study?.running }, CONFIG.MAP);
  }

  /** Direct position set (sliders / arrow keys). */
  function setPosition(id, patch) {
    const s = sourceById(id);
    if (!s) return;
    Object.assign(s, clampPosition(patch, currentRange()));
    engine.setSourcePosition(s.id, s.az, s.el, s.dist);
    engine.pathDrop(s.id, { az: s.az, el: s.el, dist: s.dist }, performance.now()); // a moving sound continues from here
  }

  function selectParam(key) {
    if (store.state.selectedParam === key) return;
    store.set({ selectedParam: key });
    ui.toast(`${PARAMS[key].label} selected`, { ms: 1400 });
  }

  function grabStart(cursor) {
    const { sources } = store.state;
    if (!cursor || !sources.length) return;
    const { source, d } = stage.nearest(cursor.az, cursor.el, sources, cursor.dist);
    if (!source || (sources.length > 1 && d > CONFIG.GRAB_RADIUS)) {
      ui.toast('Move closer to a sound to grab it', { warn: true });
      a11y?.miss();
      logger?.log('grab_miss', { az: cursor.az, el: cursor.el });
      return;
    }
    // Keep offsets so the source doesn't jump to the hand; they ease out ("magnet" feel).
    grab = {
      id: source.id,
      dAz: source.az - cursor.az,
      dEl: source.el - cursor.el,
      ratio: source.dist / cursor.dist,
    };
    engine.pathGrab(source.id); // a moving sound stops while held
    store.set({ grabbedSourceId: source.id, focusedSourceId: source.id });
    stage.burst(source.id, true);
    a11y?.grab();
    logger?.log('grab', { source_id: source.id, az: source.az, el: source.el, dist: source.dist });
  }

  /** Grabs a sound directly (the 3D mouse path): no hand cursor, the caller moves it with move3d(). */
  function grab3d(id) {
    const source = sourceById(id);
    if (!source || store.state.study?.running) return false;
    if (grab) grabEnd();
    grab = { id, dAz: 0, dEl: 0, ratio: 1, direct: true };
    engine.pathGrab(id);
    store.set({ grabbedSourceId: id, focusedSourceId: id });
    stage.burst(id, true);
    a11y?.grab();
    logger?.log('grab', { source_id: id, az: source.az, el: source.el, dist: source.dist, extra: { via: '3d' } });
    return true;
  }

  /** Moves the directly grabbed sound to a new place ({az, el, dist}; any field may be left out). */
  function move3d(pos) {
    if (!grab?.direct) return;
    const s = sourceById(grab.id);
    if (!s) return;
    Object.assign(s, clampPosition(pos, currentRange()));
    engine.setSourcePosition(s.id, s.az, s.el, s.dist);
  }

  /** Copies a sound (the focused one by default) and places the copy in an empty spot of the room. */
  function cloneSource(id = store.state.focusedSourceId) {
    const { sources } = store.state;
    const from = sourceById(id);
    if (!from || store.state.study?.running) return null;
    if (sources.length >= MAX_SOURCES) {
      ui.toast(`That's the most sounds the room can hold (${MAX_SOURCES})`, { warn: true });
      return null;
    }
    const pos = scatterPosition(sources, currentRange());
    const created = engine.cloneSource(from.id, nextCloneId(sources), cloneName(from.name, sources), pos, { ...from.params });
    if (!created) return null;
    store.set({ sources: [...sources, created], focusedSourceId: created.id });
    stage.burst(created.id, true);
    ui.toast(`${created.name} added: grab it to move it`, { ms: 1800, tip: 'clone' });
    logger?.log('clone', { source_id: created.id, extra: { from: from.id } });
    return created;
  }

  /** Removes a copy (the focused one by default). The original sounds of a track stay. */
  function removeSource(id = store.state.focusedSourceId) {
    const s = sourceById(id);
    if (!s) return false;
    if (s.cloneOf === undefined) {
      ui.toast('Only copies can be removed', { warn: true });
      return false;
    }
    if (grab?.id === id) grabEnd();
    engine.removeSource(id);
    const rest = store.state.sources.filter((x) => x.id !== id);
    store.set({ sources: rest, focusedSourceId: rest.some((x) => x.id === s.cloneOf) ? s.cloneOf : rest[0]?.id ?? 0, hoverSourceId: null });
    ui.toast(`${s.name} removed`, { ms: 1400, tip: 'remove' });
    logger?.log('clone_remove', { source_id: id });
    return true;
  }

  function grabEnd() {
    if (!grab) return;
    const s = sourceById(grab.id);
    logger?.log('release', { source_id: grab.id, az: s?.az, el: s?.el, dist: s?.dist });
    if (s) engine.pathDrop(s.id, { az: s.az, el: s.el, dist: s.dist }, performance.now());
    a11y?.release();
    stage.burst(grab.id, false);
    grab = null;
    store.set({ grabbedSourceId: null });
  }

  function adjustStart(y) {
    const key = store.state.selectedParam;
    const f = sourceById(store.state.focusedSourceId) ?? store.state.sources[0];
    if (!f) return;
    adj = { key, startValue: f.params[key], startY: y, tick: Math.floor(((f.params[key] - PARAMS[key].min) / (PARAMS[key].max - PARAMS[key].min)) * 10) };
    logger?.log('adjust_start', { source_id: f.id, param: key, value: f.params[key] });
  }

  function adjustEnd() {
    if (!adj) return;
    const f = sourceById(store.state.focusedSourceId);
    const def = PARAMS[adj.key];
    const v = f?.params[adj.key];
    if (v !== undefined) {
      a11y?.adjustEnd(def.label, def.format(v));
      logger?.log('adjust_end', { source_id: f.id, param: adj.key, value: v });
    }
    adj = null;
  }

  return {
    grabStart,
    grab3d,
    move3d,
    cloneSource,
    removeSource,
    grabEnd,
    focus,
    setParam,
    setPosition,
    selectParam,
    toneTargets,
    flash,
    bump,
    lastChange,
    get adjusting() {
      return !!adj;
    },
    get grabbing() {
      return !!grab;
    },
    get grabbedId() {
      return grab ? grab.id : null;
    },
    reset() {
      if (grab) grabEnd();
      adj = null;
    },
    get lastCursor() {
      return store.state.cursor.right;
    },
    resetParam(key = store.state.selectedParam) {
      setParam(key, engine.paramDefault(key));
    },
    /** Every sound as the track brought it: copies removed, tone settings at their start values, back on its start spot. */
    resetSounds() {
      if (grab) grabEnd();
      adj = null;
      for (const s of store.state.sources) if (s.cloneOf !== undefined) engine.removeSource(s.id);
      const sources = store.state.sources.filter((s) => s.cloneOf === undefined);
      const stems = engine.currentTrack?.stems ?? [];
      for (const s of sources) {
        for (const key of PARAM_KEYS) setParam(key, engine.paramDefault(key), [s]);
        const home = stems[s.id];
        if (home) setPosition(s.id, { az: home.az, el: home.el, dist: home.dist });
      }
      store.set({ sources, focusedSourceId: sources.some((s) => s.id === store.state.focusedSourceId) ? store.state.focusedSourceId : sources[0]?.id ?? 0, grabbedSourceId: null, hoverSourceId: null });
    },

    /** Called once per frame. */
    update(gests, frame, now) {
      const dt = Math.min(0.1, (now - lastNow) / 1000 || 0.016);
      lastNow = now;
      const st = store.state;
      const r = gests.right;
      const l = gests.left;
      const sliderMode = st.study?.condition === 'slider';

      // cursor from the right palm
      let cursor = null;
      if (r.palm) {
        // measured against the screen, then turned by the view (zero turn outside) so it is a direction in the room
        cursor = cursorToRoom(handToSpherical(r.palm, r.scale || 0.19, CONFIG.MAP), getCamera());
        st.cursor.right = cursor;
      } else {
        st.cursor.right = null;
      }
      st.cursor.left = l.palm ? { count: l.count } : null;

      for (const ev of gests.events) {
        if (sliderMode) continue;
        switch (ev.type) {
          case 'grabStart': grabStart(cursor); break;
          case 'grabEnd': grabEnd(); break;
          case 'swipe':
            flash.swipe = now;
            logger?.log('swipe', { extra: { dir: ev.dir } });
            actions.changeTrack(ev.dir === 'right' ? 1 : -1);
            break;
          case 'select': {
            const key = PARAM_BY_FINGERS[ev.count];
            if (key) {
              selectParam(key);
              a11y?.select(PARAMS[key].label);
              logger?.log('select', { param: key });
            }
            break;
          }
          case 'adjustStart': adjustStart(ev.y); break;
          case 'adjustEnd': adjustEnd(); break;
          case 'reset': {
            const key = st.selectedParam;
            setParam(key, engine.paramDefault(key));
            ui.toast(`${PARAMS[key].label} reset`, { ms: 1400 });
            flash.reset = now;
            a11y?.reset();
            logger?.log('reset', { param: key });
            break;
          }
          default: break;
        }
      }

      // left pinch-drag: relative adjust of the selected param
      if (adj && l.palm) {
        const def = PARAMS[adj.key];
        const v = adj.startValue + (adj.startY - l.palm.y) * (def.max - def.min) * CONFIG.ADJUST_SENSITIVITY;
        setParam(adj.key, v);
        const f = sourceById(st.focusedSourceId);
        if (f) {
          const d = PARAMS[adj.key];
          const bucket = Math.floor(((f.params[adj.key] - d.min) / (d.max - d.min)) * 10);
          if (bucket !== adj.tick) {
            adj.tick = bucket;
            a11y?.tick(); // soft click each time the value crosses 10% of its range
          }
        }
      }

      // while grabbed: follow the hand
      if (grab && cursor && !grab.direct) {
        const s = sourceById(grab.id);
        if (s) {
          const k = Math.exp(-dt / 0.35);
          grab.dAz *= k;
          grab.dEl *= k;
          grab.ratio = 1 + (grab.ratio - 1) * k;
          Object.assign(s, clampPosition({ az: cursor.az + grab.dAz, el: cursor.el + grab.dEl, dist: cursor.dist * grab.ratio }, currentRange()));
          engine.setSourcePosition(s.id, s.az, s.el, s.dist);
        }
      }

      // hover target + hint
      let hoverId = null;
      if (cursor && !grab && st.sources.length) {
        const { source, d } = stage.nearest(cursor.az, cursor.el, st.sources, cursor.dist);
        if (source && (st.sources.length === 1 || d <= CONFIG.GRAB_RADIUS)) hoverId = source.id;
      }
      if (hoverId !== st.hoverSourceId) {
        store.set({ hoverSourceId: hoverId });
        if (hoverId !== null) a11y?.hover(sourceById(hoverId)?.name ?? '');
      }

      const h = hintFor({
        mode: frame?.source === 'mouse' ? 'mouse' : st.inputMode, // the mouse can steer with hand control on too
        adjusting: adj ? PARAMS[adj.key].label : null,
        grabbed: grab ? sourceById(grab.id)?.name ?? 'sound' : null,
        hasCursor: !!cursor,
        hover: hoverId !== null ? sourceById(hoverId)?.name ?? 'sound' : null,
      });
      setHint(h.text, h.active);
    },
  };
}
