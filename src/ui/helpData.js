// The "How do I…?" help: plain questions with short answers, grouped, and a search over them.
// Answers are our own static HTML (never user input).

export const HELP = [
  {
    title: 'Getting started',
    items: [
      { q: 'How do I hear the 3D sound?', a: 'Put on headphones and press the yellow <b>Play</b> button at the top. The 3D effect only works properly on headphones. On speakers, open <b>Setup → Sound</b> and choose <b>Speakers</b>.' },
      { q: 'How do I play my own music?', a: 'Press the <b>+</b> next to the track name, or drag an audio file onto the window.' },
      { q: 'How do I play Spotify or YouTube here?', a: 'Open Spotify or YouTube in another Chrome tab and start a song. Then press <b>Play ▸ Spotify YouTube</b> at the top right, pick that tab and tick <b>Share tab audio</b>. The music plays here in 3D, and it never leaves your computer.', k: 'live tab connect music stream' },
      { q: 'How do I connect a tab with one click?', a: 'Install the free <b>Tab Connector</b> extension. After that, click its icon on the Spotify or YouTube tab and it connects straight away.', k: 'extension chrome' },
      { q: 'How do I stop the live music?', a: 'Press <b>Stop</b> in the top bar (the same button that said Play).', k: 'live disconnect' },
      { q: 'How do I change the track?', a: 'Use the arrows next to the track name, press <kbd>[</kbd> or <kbd>]</kbd>, or swipe your right hand.' },
    ],
  },
  {
    title: 'Moving sounds',
    items: [
      { q: 'How do I move a sound?', a: 'Drag a ball with the mouse, on the flat map or in the 3D room. The wheel brings it nearer or farther. With the camera on, pinch near it with your right hand and move; the mouse still works then too.' },
      { q: 'How do I use my hands instead of the mouse?', a: 'Press <b>Camera</b> at the top (or <kbd>M</kbd>) and allow the camera. That is all: the app starts following your hand straight away, and the mouse keeps working too. Right hand: pinch to grab, swipe to change track. Left hand: hold up 1–5 fingers to pick a setting, pinch and drag to change it, make a fist to reset.', k: 'camera gesture' },
      { q: 'How do I make sounds circle around me?', a: 'Open the <b>Move</b> tool on the left and turn on <b>Auto-orbit</b>, or press <kbd>G</kbd>.', k: 'orbit spin rotate' },
      { q: 'How do I copy a sound?', a: 'Open the <b>Sounds</b> tool and press <b>Copy sound</b>, or press <kbd>+</kbd>. Press <kbd>Delete</kbd> to remove a copy.', k: 'clone duplicate' },
      { q: 'How do I switch between the map and the 3D view?', a: 'Press <kbd>V</kbd> or press <b>Swap view</b> on the small window.' },
    ],
  },
  {
    title: 'Sound and mixing',
    items: [
      { q: 'How do I change bass, treble or volume of one sound?', a: 'Point at the lime <b>Tone</b> bubble on the right edge. Its sliders change the sound you picked.', k: 'eq tone slider' },
      { q: 'How do I change the bass or treble of the whole song?', a: 'Open the <b>Mix</b> tool on the left (or press <kbd>P</kbd>).', k: 'eq equalizer' },
      { q: 'How do I mute or solo one sound?', a: 'In the <b>Mix</b> tool, each sound has its own <b>Mute</b> and <b>Solo</b> buttons.' },
      { q: 'How do I add echo or a filter?', a: 'Both are in the <b>Mix</b> tool. Reverb for a single sound is in the Tone bubble.', k: 'reverb effect' },
      { q: 'How do I skip ahead, loop or change the speed?', a: 'Use the <b>Deck</b> at the bottom: <b>−10 / +10</b> to skip, <b>A / B / Loop</b> to repeat a part, and <b>Speed</b>. The Deck is hidden for live Spotify or YouTube sound, because a live stream has no start or end.', k: 'timeline seek tempo' },
    ],
  },
  {
    title: 'The room and the look',
    items: [
      { q: 'How do I change the room?', a: 'Open the <b>Scene</b> tool on the left and pick a room or a ready-made scene.', k: 'world scene environment' },
      { q: 'How do I make the lights brighter or react more?', a: 'Open the <b>Lights</b> tool on the left. Brightness is on top, and <b>How the lights react</b> has the rest.', k: 'visuals sensitivity brightness' },
      { q: 'How do I see just the room and the waves?', a: 'Press <kbd>F</kbd> for Watch mode. Press <kbd>F</kbd> or <kbd>Esc</kbd> to leave.', k: 'fullscreen full screen' },
      { q: 'How do I make it run smoother?', a: 'Open <b>Setup → Look</b> and choose <b>Light</b>, or lower the <b>Detail</b>.', k: 'slow lag performance fps' },
    ],
  },
  {
    title: 'Setup and accessibility',
    items: [
      { q: 'Where are the settings?', a: 'Point at the cream <b>Setup</b> bubble on the right edge (under Tone), or press <kbd>,</kbd>. It has Control, Sound, Look and More.', k: 'options preferences' },
      { q: 'How do I turn on head tracking?', a: 'Open <b>Setup → Control → Head tracking</b>, or press <kbd>T</kbd>. Press <kbd>Z</kbd> to recentre.', k: 'camera head' },
      { q: 'How do I use it without looking at the screen?', a: 'Open <b>Setup → More</b> and turn on <b>Audio cues &amp; speech</b> (<kbd>A</kbd>) and <b>Screen off</b> (<kbd>X</kbd>).', k: 'accessibility blind screen reader' },
      { q: 'How do I record what I hear?', a: 'Press <b>Record</b> at the top (or <kbd>R</kbd>). Extra options are in <b>Setup → More</b>. Recording is off while a live tab is connected.' },
      { q: 'How do I see the quick tour again?', a: 'Open <b>Setup → More</b> and press <b>Quick tour</b>. It also brings back the one-time tips that explain each feature the first time you use it.', k: 'tutorial intro guide tips' },
    ],
  },
  {
    title: 'Keyboard shortcuts',
    items: [
      { q: 'Play or pause', a: '<kbd>Space</kbd>', key: true },
      { q: 'Previous / next track', a: '<kbd>[</kbd> <kbd>]</kbd>', key: true },
      { q: 'Skip back / ahead 10 seconds', a: '<kbd>J</kbd> <kbd>K</kbd>', key: true },
      { q: 'Move the picked sound 10°', a: '<kbd>←</kbd> <kbd>→</kbd>', key: true },
      { q: 'Open a tool (Sounds, Move, Mix, Scene, Lights)', a: '<kbd>Alt</kbd> + <kbd>1</kbd>–<kbd>5</kbd>', key: true },
      { q: 'Headphones or speakers (3D / stereo)', a: '<kbd>S</kbd>', key: true },
      { q: 'Mouse or hands', a: '<kbd>M</kbd>', key: true },
      { q: 'Watch mode', a: '<kbd>F</kbd>', key: true },
      { q: 'Setup', a: '<kbd>,</kbd>', key: true },
      { q: 'Orbit on or off', a: '<kbd>G</kbd>', key: true },
      { q: 'Record', a: '<kbd>R</kbd>', key: true },
      { q: 'Kill low / mid / high', a: '<kbd>Shift</kbd> + <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd>', key: true },
      { q: 'Open this help', a: '<kbd>H</kbd> or <kbd>?</kbd>', key: true },
    ],
  },
];

const strip = (html) => String(html).replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&');

/**
 * Keeps only the questions that match every word typed (in the question, the answer or its keywords).
 * Empty query = everything. Sections left with no questions are dropped.
 */
export function filterHelp(sections, query) {
  const words = String(query ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return sections;
  const out = [];
  for (const sec of sections) {
    const items = sec.items.filter((it) => {
      const hay = `${it.q} ${strip(it.a)} ${it.k ?? ''} ${sec.title}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    });
    if (items.length) out.push({ ...sec, items });
  }
  return out;
}
