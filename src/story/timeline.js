// A guided-story runner. Pure: no DOM, no audio, no clock of its own (the caller passes `now`).
//
// A story is a list of steps. A step ends in one of two ways, so it can never get stuck:
//   - `done(ctx)` returns true (the person did the thing), but not before `minMs`, so a quick reaction doesn't rush it
//   - `maxMs` has passed (the fallback)
// A step may also have `cues`: things to happen at given times inside it (`{ at: ms, id }`).
// The runner only reports what should happen (events); the caller makes the pictures and sounds.

/**
 * @typedef {{at:number, id:string}} Cue
 * @typedef {{id:string, minMs?:number, maxMs:number, done?:(ctx:any)=>boolean, cues?:Cue[]}} Step
 * @typedef {{type:'enter'|'cue'|'exit'|'finish', id?:string, index?:number, reason?:'done'|'timeout'|'skip'|'end'}} StoryEvent
 */

/** Sum of the longest each step can take: the story's longest possible length. */
export function longestMs(steps) {
  return steps.reduce((a, s) => a + s.maxMs, 0);
}

/** @param {Step[]} steps */
export function createTimeline(steps) {
  for (const s of steps) {
    if (!(s.maxMs > 0)) throw new Error(`Step "${s.id}" needs a maxMs, so it can never get stuck`);
  }
  let index = -1; // -1 = not started
  let stepStart = 0;
  let finished = false;
  let cuesDone = 0;

  function enter(i, now, events) {
    index = i;
    stepStart = now;
    cuesDone = 0;
    events.push({ type: 'enter', id: steps[i].id, index: i });
  }

  return {
    get running() { return index >= 0 && !finished; },
    get finished() { return finished; },
    get index() { return index; },
    get step() { return index >= 0 && !finished ? steps[index] : null; },
    /** @returns {StoryEvent[]} */
    start(now) {
      const events = [];
      index = -1;
      finished = false;
      enter(0, now, events);
      return events;
    },
    /**
     * Call every frame while running.
     * @param {number} now ms
     * @param {any} ctx whatever the steps' `done` functions look at
     * @returns {StoryEvent[]}
     */
    update(now, ctx = {}) {
      const events = [];
      if (index < 0 || finished) return events;
      const step = steps[index];
      const elapsed = now - stepStart;
      const cues = step.cues ?? []; // fired once each, in order, as the step's time passes them
      while (cuesDone < cues.length && cues[cuesDone].at <= elapsed) {
        events.push({ type: 'cue', id: cues[cuesDone].id, index });
        cuesDone++;
      }
      const early = (step.minMs ?? 0) <= elapsed && typeof step.done === 'function' && step.done(ctx);
      if (early || elapsed >= step.maxMs) {
        events.push({ type: 'exit', id: step.id, index, reason: early ? 'done' : 'timeout' });
        if (index + 1 >= steps.length) {
          finished = true;
          events.push({ type: 'finish', reason: 'end' });
        } else {
          enter(index + 1, now, events);
        }
      }
      return events;
    },
    /** Skip: ends the story now. */
    skip() {
      const events = [];
      if (index < 0 || finished) return events;
      events.push({ type: 'exit', id: steps[index].id, index, reason: 'skip' });
      finished = true;
      events.push({ type: 'finish', reason: 'skip' });
      return events;
    },
    /** 0..1 through the story's longest possible length, for a progress hint. */
    progress(now) {
      if (index < 0) return 0;
      if (finished) return 1;
      const before = steps.slice(0, index).reduce((a, s) => a + s.maxMs, 0);
      return Math.min(1, (before + Math.min(now - stepStart, steps[index].maxMs)) / longestMs(steps));
    },
  };
}
