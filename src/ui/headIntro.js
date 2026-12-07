import { CONFIG } from '../config.js';

const I = CONFIG.HEAD.INTRO;

export const STEPS = [
  { id: 'phones', title: 'Headphones on', text: 'Put on wired headphones, and turn off any spatial audio or head tracking built into them.', note: 'Your video stays on this device. Hand gestures pause while head tracking is on.', button: 'Continue' },
  { id: 'centre', title: 'Look at the screen', text: 'Look at the centre of the screen and hold still.' },
  { id: 'left', title: 'Turn left', text: 'Turn your head slowly to the left. The sound stays where it is.' },
  { id: 'right', title: 'Turn right', text: 'Now slowly to the right.' },
  { id: 'lean', title: 'Lean in', text: 'Now lean towards the screen. The sound gets closer.' },
  { id: 'final', title: 'Hear the difference', text: 'Press T to switch head tracking off and on and compare. Press I for immersive mode.', button: 'Done' },
];

/**
 * Is this step finished? Pure, so the thresholds can be tested.
 * @param {string} id @param {{pose:{yaw:number,z:number}, status:string, elapsedMs:number}} s
 */
export function stepDone(id, { pose, status, elapsedMs }) {
  switch (id) {
    case 'centre': return status === 'tracking' && elapsedMs >= I.CENTRE_MS;
    case 'left': return pose.yaw <= I.LEFT_DEG;
    case 'right': return pose.yaw >= I.RIGHT_DEG;
    case 'lean': return pose.z <= -I.LEAN_M;
    default: return false;
  }
}

export function introSeen() {
  try {
    return localStorage.getItem(I.STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}
function markSeen() {
  try {
    localStorage.setItem(I.STORAGE_KEY, '1');
  } catch {
    /* ignore */
  }
}

/**
 * First-run introduction for head tracking (about 30 s). One sound plays straight ahead; the user turns left,
 * right and leans in, and each step moves on when they really did it. Skippable, repeatable, restores everything.
 */
export function createHeadIntro({ store, engine, speak, mount }) {
  const el = document.createElement('div');
  el.className = 'head-intro';
  el.hidden = true;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', 'Head tracking introduction');
  el.innerHTML = `
    <div class="hi-count"></div>
    <div class="hi-title"></div>
    <div class="hi-text"></div>
    <div class="hi-note"></div>
    <div class="hi-warn" hidden></div>
    <div class="hi-bar"><i></i></div>
    <div class="hi-actions"><button class="btn primary hi-next" hidden></button><button class="btn ghost hi-skip">Skip</button></div>`;
  mount.appendChild(el);
  const q = (s) => el.querySelector(s);

  let active = false;
  let step = 0;
  let stepStart = 0;
  let noFaceSince = null;
  let advanceAt = 0; // short pause after a step completes so "Got it" can be seen
  let stuck = false; // the step is taking long: the button skips just this step

  function playOnlyOne(on) {
    const sources = store.state.sources;
    for (const s of sources) {
      if (on) {
        engine.setSourcePosition(s.id, 0, 0, 1.5);
        engine.setSourceParam(s.id, 'gain', s.id === sources[0].id ? 1 : 0);
      } else {
        engine.setSourcePosition(s.id, s.az, s.el, s.dist);
        engine.setSourceParam(s.id, 'gain', s.params.gain);
      }
    }
  }

  function show(i, now) {
    step = i;
    stepStart = now;
    advanceAt = 0;
    stuck = false;
    noFaceSince = null;
    const def = STEPS[i];
    q('.hi-count').textContent = `Step ${i + 1} of ${STEPS.length}`;
    q('.hi-title').textContent = def.title;
    q('.hi-text').textContent = def.text;
    q('.hi-note').textContent = def.note ?? '';
    q('.hi-warn').hidden = true;
    q('.hi-bar i').style.width = `${(i / (STEPS.length - 1)) * 100}%`;
    const next = q('.hi-next');
    next.hidden = !def.button;
    next.textContent = def.button ?? '';
    q('.hi-skip').textContent = def.button ? 'Skip' : 'Skip intro';
    el.classList.remove('got');
    speak?.(def.text);
  }

  function end(now, { seen = true } = {}) {
    if (!active) return;
    active = false;
    el.hidden = true;
    playOnlyOne(false);
    if (seen) markSeen();
  }

  q('.hi-next').addEventListener('click', () => (step >= STEPS.length - 1 ? end(performance.now()) : show(step + 1, performance.now())));
  q('.hi-skip').addEventListener('click', () => {
    const now = performance.now();
    if (stuck && step < STEPS.length - 1) show(step + 1, now);
    else end(now);
  });

  return {
    get active() { return active; },
    start(now = performance.now()) {
      if (active || !store.state.sources.length) return;
      active = true;
      el.hidden = false;
      playOnlyOne(true);
      show(0, now);
    },
    stop() { end(performance.now(), { seen: false }); },
    update(now) {
      if (!active) return;
      const h = store.state.head;
      if (!h.enabled) return end(now, { seen: false }); // switched off during the intro
      const def = STEPS[step];
      if (def.button) return;
      if (advanceAt) {
        if (now >= advanceAt) show(step + 1, now);
        return;
      }
      if (stepDone(def.id, { pose: h.pose, status: h.status, elapsedMs: now - stepStart })) {
        el.classList.add('got');
        q('.hi-text').textContent = 'Got it ✓';
        advanceAt = now + 700;
        return;
      }
      // trouble shooting: no face found for a while, or a step is taking long
      if (def.id === 'centre' && !h.simulate && h.status !== 'tracking') {
        noFaceSince ??= now;
        const warn = q('.hi-warn');
        const hide = now - noFaceSince < I.NO_FACE_MS;
        if (warn.hidden !== hide) warn.hidden = hide; // writes only on change: this runs every frame
        const msg = "I can't see your face. Check the light on your face, sit about an arm's length from the camera, and face it.";
        if (warn.textContent !== msg) warn.textContent = msg;
      } else {
        noFaceSince = null;
        const warn = q('.hi-warn');
        if (!warn.hidden) warn.hidden = true;
      }
      stuck = now - stepStart > I.SKIP_AFTER_MS;
      const skip = q('.hi-skip');
      const skipText = stuck ? 'Skip this step' : 'Skip intro';
      if (skip.textContent !== skipText) skip.textContent = skipText;
    },
  };
}
