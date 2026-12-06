// Performs "First Night" (story/firstNight.js) with the app's sounds and pictures. The timeline decides what happens
// next; this does it: stem levels, the dark, the moon and aurora, the prompts, and the hand-over at the end.

import { createTimeline } from './timeline.js';
import { FIRST_NIGHT, BEHIND_DEG, FACE_DEG } from './firstNight.js';
import { wrapAz } from '../mapping/placement.js';

export const STORY_SEEN_KEY = 'gsam.firstNightSeen';
export const STORY_TRACK = 'Night Garden';

export function storySeen() {
  try {
    return localStorage.getItem(STORY_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}
export function markStorySeen() {
  try {
    localStorage.setItem(STORY_SEEN_KEY, '1');
  } catch { /* storage unavailable */ }
}

const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
const byName = (sources, part) => sources.find((s) => s.name.includes(part));

/**
 * @param {{
 *   store:any, engine:any, controller:any,
 *   getScene:()=>any, getView:()=>any,
 *   speak:(t:string)=>void, toast:(t:string, o?:any)=>void,
 *   prepare:()=>boolean,   // switches to the lake, Night Garden, orbs and room echo; false if it can't
 *   setLocked:(on:boolean)=>void, // blocks changing track or world while the story runs
 *   mount:HTMLElement,
 * }} deps
 */
export function createStory({ store, engine, controller, getScene, getView, speak, toast, prepare, setLocked, mount, onFinish = () => {} }) {
  const caption = document.createElement('div');
  caption.className = 'story-caption';
  caption.setAttribute('aria-live', 'polite');
  const dark = document.createElement('div');
  dark.className = 'story-dark';
  mount.append(dark, caption);

  let tl = null;
  let settling = false;
  let gains = []; // { id, name, cur, target, full }
  const reveal = { moon: { cur: 0, target: 0 }, aurora: { cur: 0, target: 0 } };
  const latch = { facedLeft: false, facedRight: false, lookedBehind: false, grabbed: false };
  let lastNow = 0;

  const gainOf = (part) => gains.find((g) => g.name.includes(part));
  const bring = (part, to = 1) => {
    const g = gainOf(part);
    if (g) g.target = to * g.full;
  };

  function showCaption(text) {
    caption.textContent = text;
    caption.classList.add('show');
  }

  function handle(events) {
    for (const e of events) {
      if (e.type === 'enter') {
        const step = FIRST_NIGHT[e.index];
        showCaption(step.prompt);
        speak(step.prompt);
      } else if (e.type === 'cue') {
        cue(e.id);
      } else if (e.type === 'exit' && e.id === 'owl') {
        reveal.moon.target = 1; // turning round (or just waiting) shows the moon
      } else if (e.type === 'finish') {
        finish(e.reason);
      }
    }
  }

  function cue(id) {
    const sources = store.state.sources;
    switch (id) {
      case 'reveal-lake':
        dark.style.transition = 'opacity 3.5s ease';
        dark.style.opacity = '0';
        break;
      case 'chime': bring('Chimes'); break;
      case 'cricket-left': bring('front left'); break;
      case 'cricket-right': {
        const c = byName(sources, 'back right');
        if (c) controller.setPosition(c.id, { az: 55, el: 0, dist: 2.5 }); // the story needs it on the right
        bring('back right');
        break;
      }
      case 'owl': bring('Owl'); break;
      case 'bee': bring('Bee'); break;
      case 'aurora': reveal.aurora.target = 1; break;
      case 'music-1': bring('Water'); break;
      case 'music-2': bring('Leaves'); break;
      case 'music-3': bring('Chimes'); break;
      case 'music-4':
        for (const g of gains) g.target = g.full; // the whole garden
        break;
      case 'drift-in': {
        const l = byName(sources, 'Leaves');
        if (l) controller.setPosition(l.id, { az: 20, el: 0, dist: 1 }); // within reach
        break;
      }
      default: break;
    }
  }

  function finish(reason) {
    for (const g of gains) g.target = g.full;
    reveal.moon.target = 1;
    reveal.aurora.target = 1;
    dark.style.transition = 'opacity 1s ease';
    dark.style.opacity = '0';
    caption.classList.remove('show');
    store.state.storyFaced = [];
    markStorySeen();
    setLocked(false);
    settling = true; // levels and the sky ease back over the next seconds
    toast(reason === 'skip' ? 'First Night skipped: every sound is yours' : 'Your turn: move the sounds', { ms: 2600 });
    onFinish(reason);
  }

  const api = {
    get running() { return !!tl && tl.running; },
    /** Starts the story. Returns false (and says why) if it can't. */
    begin(now) {
      if (api.running) return false;
      if (!prepare()) return false;
      const sources = store.state.sources;
      if (!byName(sources, 'Owl') || !byName(sources, 'Bee')) {
        toast('First Night needs the Night Garden track', { warn: true });
        return false;
      }
      gains = sources.map((s) => ({ id: s.id, name: s.name, cur: 0, target: 0, full: s.params?.gain ?? 1 }));
      for (const g of gains) engine.setSourceParam(g.id, 'gain', 0);
      reveal.moon = { cur: 0, target: 0 };
      reveal.aurora = { cur: 0, target: 0 };
      getScene()?.setReveal({ moon: 0, aurora: 0 });
      Object.assign(latch, { facedLeft: false, facedRight: false, lookedBehind: false, grabbed: false });
      dark.style.transition = 'none';
      dark.style.opacity = '1';
      void dark.offsetWidth;
      setLocked(true);
      settling = false;
      lastNow = now;
      tl = createTimeline(FIRST_NIGHT);
      handle(tl.start(now));
      return true;
    },
    /** Esc: ends the story, restoring every sound and the whole sky. */
    skip() {
      if (!api.running) return false;
      handle(tl.skip());
      return true;
    },
    /** Called every frame. */
    update(now) {
      if (!tl) return;
      const dt = Math.min(0.1, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      if (tl.running) {
        const yaw = getView().look.yaw;
        const sources = store.state.sources;
        const left = byName(sources, 'front left');
        const right = byName(sources, 'back right');
        const facing = (s) => !!s && Math.abs(wrapAz(yaw - s.az)) < FACE_DEG;
        const fl = gainOf('front left')?.cur > 0.2 && facing(left);
        const fr = gainOf('back right')?.cur > 0.2 && facing(right);
        latch.facedLeft ||= fl;
        latch.facedRight ||= fr;
        latch.lookedBehind ||= Math.abs(wrapAz(yaw)) > BEHIND_DEG;
        latch.grabbed ||= controller.grabbing;
        // each cricket lights up while it is faced
        store.state.storyFaced = [fl && left?.id, fr && right?.id].filter((x) => x !== false && x !== undefined);
        handle(tl.update(now, latch));
      }
      if (tl.running || settling) {
        let moving = false;
        for (const g of gains) {
          const next = damp(g.cur, g.target, 1.4, dt);
          if (Math.abs(next - g.cur) > 0.002) {
            g.cur = next;
            engine.setSourceParam(g.id, 'gain', g.cur);
            moving = true;
          }
        }
        for (const k of ['moon', 'aurora']) {
          const r = reveal[k];
          r.cur = damp(r.cur, r.target, 0.9, dt);
          if (Math.abs(r.target - r.cur) > 0.002) moving = true;
        }
        getScene()?.setReveal({ moon: reveal.moon.cur, aurora: reveal.aurora.cur });
        if (settling && !moving) {
          settling = false;
          for (const g of gains) engine.setSourceParam(g.id, 'gain', g.full); // exactly where they belong
          getScene()?.setReveal({ moon: 1, aurora: 1 });
        }
      }
    },
  };
  return api;
}
