// "First Night": a 90-second guided piece in Still Lake (IMMERSIVE_PLAN V6). Plain data for story/timeline.js.
//
// What the story looks at (`ctx`), filled in by the app each frame:
//   facedLeft / facedRight   the person has faced the left / right cricket (head or mouse view)
//   lookedBehind             the view has turned far enough round to see behind the start (the moon)
//   grabbed                  the person has grabbed a sound
// Every step also ends on its own after `maxMs`, so the story never waits for something that was missed.

/** How far round (degrees from straight ahead) counts as "behind". */
export const BEHIND_DEG = 120;
/** How close (degrees) the view has to be to a sound to count as facing it. */
export const FACE_DEG = 25;

export const FIRST_NIGHT = [
  // 0–10 s: darkness, one chime ahead; its light reveals the lake
  {
    id: 'chime',
    minMs: 7000,
    maxMs: 10000,
    cues: [{ at: 0, id: 'dark' }, { at: 1200, id: 'chime' }, { at: 3500, id: 'reveal-lake' }],
    prompt: 'It is dark. Listen: one soft chime, straight ahead.',
  },
  // 10–25 s: a cricket on the left, then on the right; each lights up when faced
  {
    id: 'crickets',
    minMs: 9000,
    maxMs: 15000,
    cues: [{ at: 0, id: 'cricket-left' }, { at: 6000, id: 'cricket-right' }],
    done: (ctx) => !!(ctx.facedLeft && ctx.facedRight),
    prompt: 'A cricket on your left. Another on your right. Turn to find them.',
  },
  // 25–40 s: an owl calls from behind; turning far enough reveals the moon
  {
    id: 'owl',
    minMs: 6000,
    maxMs: 15000,
    cues: [{ at: 0, id: 'owl' }],
    done: (ctx) => !!ctx.lookedBehind,
    prompt: 'An owl, behind you. Turn all the way round.',
  },
  // 40–60 s: a bee circles the listener once, slowly
  {
    id: 'bee',
    minMs: 20000,
    maxMs: 20000,
    cues: [{ at: 0, id: 'moon-settle' }, { at: 1000, id: 'bee' }],
    prompt: 'A bee, circling you slowly.',
  },
  // 60–80 s: the music arrives, one stem from each direction; the aurora wakes up
  {
    id: 'music',
    minMs: 20000,
    maxMs: 20000,
    cues: [{ at: 0, id: 'aurora' }, { at: 1000, id: 'music-1' }, { at: 6000, id: 'music-2' }, { at: 11000, id: 'music-3' }, { at: 15000, id: 'music-4' }],
    prompt: 'The music arrives, one part from each direction.',
  },
  // 80–90 s: "Now move them." One sound drifts within reach, and control passes to the person
  {
    id: 'hand-over',
    minMs: 3000,
    maxMs: 10000,
    cues: [{ at: 0, id: 'drift-in' }],
    done: (ctx) => !!ctx.grabbed,
    prompt: 'Now move them.',
  },
];
