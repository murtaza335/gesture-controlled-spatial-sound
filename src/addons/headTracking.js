import { CONFIG } from '../config.js';
import { createHeadFilter } from '../filters/headFilter.js';
import { makeNeutral, subtractNeutral, lerpPose } from '../mapping/headPose.js';
import { createAttention, attentionGains } from '../mapping/attention.js';

const AXES = ['yaw', 'pitch', 'roll', 'x', 'y', 'z'];

function loadNeutral() {
  try {
    const v = JSON.parse(localStorage.getItem(CONFIG.HEAD.STORAGE_KEY) ?? 'null');
    return v && AXES.every((k) => typeof v[k] === 'number') ? v : makeNeutral();
  } catch {
    return makeNeutral();
  }
}
function saveNeutral(n) {
  try {
    localStorage.setItem(CONFIG.HEAD.STORAGE_KEY, JSON.stringify(n));
  } catch {
    /* ignore */
  }
}

/**
 * Optional head-tracking add-on. Loaded on demand (dynamic import) the first time the switch is turned on.
 * While enabled it owns the camera: main.js stops calling the hand tracker. It turns the face into a head pose
 * and reports it in `store.state.head.pose`. It never touches the audio listener: main.js combines the pose with
 * the look-around offset (mapping/viewPose.js) so picture and sound always agree. `getLook(pose)` returns the
 * direction that look-to-listen should use (the centre of the screen when inside).
 *
 * `ensureCamera()` must resolve to true once the <video> is playing.
 */
export function createHeadTracking({ store, engine, ensureCamera, toast, isBusy = () => false, focusSource = () => {}, getLook = (pose) => pose }) {
  const cfg = CONFIG.HEAD;
  const filter = createHeadFilter(cfg);
  const attention = createAttention(cfg.ATTENTION);
  let attentionWasOn = false;
  let neutral = loadNeutral();
  let tracker = null;
  let loading = null;
  let enabled = false;
  let easeOut = null; // { from, start }
  let lastPose = makeNeutral();
  let lastNow = 0;
  let lastStatus = 'off';
  let recentreAcc = null; // { start, samples }
  let lastEdgeToast = -Infinity;

  const sim = { on: false, yaw: 0, left: false, right: false, lean: 0, leaning: false };
  const onKey = (down) => (e) => {
    if (!enabled || !sim.on || e.target?.tagName === 'INPUT' || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'q') sim.left = down;
    if (k === 'e') sim.right = down;
    if (k === 'w') sim.leaning = down;
  };
  window.addEventListener('keydown', onKey(true));
  window.addEventListener('keyup', onKey(false));
  window.addEventListener('blur', () => { sim.left = sim.right = sim.leaning = false; });

  const head = () => store.state.head;
  function setStatus(status) {
    if (status !== lastStatus) {
      lastStatus = status;
      store.set({ head: { ...head(), status } });
    }
  }

  async function loadTracker(videoEl) {
    if (tracker) return tracker;
    loading ??= import('../input/workerTracker.js').then((m) => m.createHeadTracker(videoEl));
    try {
      tracker = await loading;
    } finally {
      loading = null;
    }
    return tracker;
  }

  return {
    get enabled() { return enabled; },
    get recentring() { return !!recentreAcc; },
    get stats() { return tracker?.stats ?? null; },

    /** @returns {Promise<boolean>} true when head tracking is running. */
    async enable({ simulate = false, videoEl } = {}) {
      if (enabled) return true;
      sim.on = simulate;
      sim.yaw = 0;
      if (!simulate) {
        toast('Loading head tracking…', { ms: 1800 });
        if (!(await ensureCamera())) return false; // the camera message was already shown
        try {
          await loadTracker(videoEl);
        } catch (err) {
          console.warn('Head tracking failed to start', err);
          toast('Head tracking could not start. Hand tracking stays available.', { warn: true, ms: 5000 });
          return false;
        }
      }
      filter.reset();
      enabled = true;
      easeOut = null;
      lastStatus = '';
      store.set({ head: { ...head(), enabled: true, simulate, status: 'holding' } });
      this.recentre({ quiet: true });
      return true;
    },

    /** Switch off: sounds glide back to "moves with the head" over OFF_EASE_MS, so there is no click. */
    disable(now = performance.now()) {
      if (!enabled) return;
      enabled = false;
      recentreAcc = null;
      sim.left = sim.right = sim.leaning = false;
      easeOut = { from: { ...lastPose }, start: now };
      lastStatus = 'off';
      store.set({ head: { ...head(), enabled: false, status: 'off', faced: null, candidate: null, dwell: 0 } });
      attention.reset();
      engine.setAttention(null);
      attentionWasOn = false;
    },

    /** Look to listen on / off (only does anything while head tracking is on). */
    setAttention(on) {
      store.set({ head: { ...head(), attention: on } });
      if (!on) {
        attention.reset();
        engine.setAttention(null);
        Object.assign(head(), { faced: null, candidate: null, dwell: 0 });
        attentionWasOn = false;
      }
    },

    /** Average the head over RECENTRE_HOLD_MS and treat it as "looking at the screen". */
    recentre({ quiet = false } = {}) {
      if (!enabled) return;
      if (sim.on) {
        sim.yaw = 0;
        filter.reset();
        if (!quiet) toast('Head centred ✓', { ms: 1400 });
        return;
      }
      recentreAcc = { start: null, samples: [], quiet };
      if (!quiet) toast('Look at the screen and hold still…', { ms: 1600 });
    },

    /** Call once per frame. */
    update(now) {
      const dt = Math.min(0.1, (now - lastNow) / 1000 || 0.016);
      lastNow = now;
      const h = head();

      if (!enabled) {
        if (!easeOut) return;
        const u = Math.min(1, (now - easeOut.start) / cfg.OFF_EASE_MS);
        lastPose = lerpPose(easeOut.from, makeNeutral(), u);
        Object.assign(h.pose, lastPose); // main.js turns this into the camera and the listener
        if (u >= 1) easeOut = null;
        return;
      }

      let status;
      let pose;
      if (sim.on) {
        sim.yaw = Math.max(-90, Math.min(90, sim.yaw + ((sim.right ? 1 : 0) - (sim.left ? 1 : 0)) * cfg.SIM_TURN_DEG_S * dt));
        sim.lean += ((sim.leaning ? 1 : 0) - sim.lean) * Math.min(1, dt * 6);
        pose = { ...makeNeutral(), yaw: sim.yaw, z: -sim.lean * cfg.LEAN_SIM_M };
        status = 'tracking';
      } else {
        const s = tracker.getSample(now);
        if (recentreAcc) {
          // centring: sounds rest at "straight ahead" while we measure the resting head
          if (s.fresh && s.pose) this._collect(now, s.pose);
          pose = makeNeutral();
          status = 'tracking';
        } else {
          if (s.fresh && s.pose) {
            filter.push(now, subtractNeutral(s.pose, neutral));
            // sitting position drifts over minutes: re-centre position (not angles) slowly while facing the screen
            if (Math.abs(filter.poseAt(now).pose.yaw) < 10) {
              const k = Math.min(1, dt / cfg.POS_RECENTRE_TC_S);
              for (const a of ['x', 'y', 'z']) neutral[a] += (s.pose[a] - neutral[a]) * k;
            }
          }
          ({ pose, status } = filter.poseAt(now));
        }
      }

      // Leaning: head movement in metres, amplified a little and kept within a comfortable range.
      // The simulated head already moves by the final amount.
      const lean = (v) => Math.max(-cfg.LEAN_MAX_M, Math.min(cfg.LEAN_MAX_M, sim.on ? v : v * cfg.LEAN_GAIN));
      pose = { ...pose, x: lean(pose.x), y: lean(pose.y), z: lean(pose.z) };
      lastPose = pose;
      Object.assign(h.pose, pose);
      setStatus(recentreAcc ? 'centring' : status);

      this._attention(now, getLook(pose), h);

      if (Math.abs(pose.yaw) > cfg.RANGE_WARN_DEG && now - lastEdgeToast > 8000) {
        lastEdgeToast = now;
        toast('Near the edge of head-tracking range', { ms: 2200 });
      }
    },

    /** Look to listen: choose the faced source, set levels, and (after the dwell) make it the focused one. */
    _attention(now, pose, h) {
      if (!h.attention) return;
      const sources = store.state.sources;
      const busy = isBusy(now);
      const r = attention.update(now, pose, sources, busy || h.status !== 'tracking');
      if (r.faced !== h.faced) {
        engine.setAttention(attentionGains(r.faced, sources, cfg.ATTENTION));
        if (r.faced !== null && r.faced !== store.state.focusedSourceId) focusSource(r.faced);
      } else if (!attentionWasOn) {
        engine.setAttention(attentionGains(r.faced, sources, cfg.ATTENTION));
      }
      attentionWasOn = true;
      h.faced = r.faced;
      h.candidate = r.candidate;
      h.dwell = r.progress;
    },

    _collect(now, raw) {
      const acc = recentreAcc;
      if (!acc) return;
      acc.start ??= now;
      acc.samples.push(raw);
      if (now - acc.start < cfg.RECENTRE_HOLD_MS) return;
      recentreAcc = null;
      const ys = acc.samples.map((p) => p.yaw);
      const ps = acc.samples.map((p) => p.pitch);
      const moved = Math.max(Math.max(...ys) - Math.min(...ys), Math.max(...ps) - Math.min(...ps));
      if (acc.samples.length < 5 || moved > cfg.RECENTRE_MAX_MOVE_DEG) {
        if (!acc.quiet) toast('Hold still while centring, then press Z again', { warn: true, ms: 3000 });
        return;
      }
      const mean = (k) => acc.samples.reduce((a, p) => a + p[k], 0) / acc.samples.length;
      neutral = Object.fromEntries(AXES.map((k) => [k, mean(k)]));
      saveNeutral(neutral);
      filter.reset();
      if (!acc.quiet) toast('Head centred ✓', { ms: 1400 });
    },

    close() {
      tracker?.close();
      tracker = null;
    },
  };
}
