// First-time tips: the first time someone uses a feature, say what just happened and what to do next.
// After that the feature's usual short message is enough. Seen tips are remembered on this device.

export const TIPS_KEY = 'gsam.tipsSeen';

/**
 * Feature id → { title, text, icon }: what to expect / what to do, in plain words.
 * `icon` is a name from ui/icons.js; the card shows it in its glowing badge.
 */
export const TIPS = {
  view3d: { title: '3D view', icon: 'cube', text: 'Drag a ball to move it around the head. Scroll over a ball to bring it nearer or farther. Press I to step inside, V for the flat map.' },
  viewMap: { title: 'Map view', icon: 'flat', text: 'Left and right is where a sound sits around you, up and down is its height. Drag a ball to move it; scroll to set its distance.' },
  inside: { title: 'Inside the head', icon: 'head', text: 'Drag empty space to look around, drag a ball to move it. Press I to step back out.' },
  spatial: { title: 'Headphones or stereo', icon: 'headphones', text: 'Headphones (3D) puts sounds all around you, even behind. Plain stereo only pans left and right, which suits speakers.' },
  world: { title: 'New room', icon: 'room', text: 'It changes the look and also the echo of the sound. Press N to try the next one.' },
  preset: { title: 'Scene loaded', icon: 'room', text: 'Music, room and sound placement changed together. Pick another any time in the Scene tool.' },
  record: { title: 'Recording', icon: 'record', text: 'Everything you see and hear is being saved. Press Record (or R) again to stop, and the file downloads.' },
  clone: { title: 'Sound copied', icon: 'copy', text: 'The copy sits in an empty spot: drag it anywhere. Press Delete to remove a copy.' },
  remove: { title: 'Copy removed', icon: 'close', text: 'Press + (or Copy sound in the Sounds tool) to make another.' },
  spin: { title: 'Auto-orbit', icon: 'move', text: 'The sounds now circle slowly around your head. Press G (or the Move tool) to stop.' },
  spread: { title: 'Spread evenly', icon: 'sounds', text: 'The orbiting sounds are now the same distance apart.' },
  kill: { title: 'Band kill', icon: 'mute', text: 'Mutes one band of the whole song (low, mid or high). Press it again to bring it back.' },
  skip: { title: 'Skip', icon: 'next', text: 'J and K skip back and ahead 10 seconds. The Deck at the bottom shows where you are.' },
  speed: { title: 'Speed', icon: 'speed', text: 'Changes the tempo of the song (< and > nudge it). Set it back to 1.00× in the Deck at the bottom.' },
  watch: { title: 'Watch mode', icon: 'watch', text: 'Just the room and the music. Press F or Esc to come back.' },
  attention: { title: 'Look to listen', icon: 'eye', text: 'The sound you face gets a little louder and clearer. Press L to turn it off.' },
  output: { title: 'Club speakers', icon: 'speaker', text: 'The sound now comes from the club speakers instead of each ball. Press O to switch back.' },
  recentre: { title: 'Recentred', icon: 'auto', text: 'Straight ahead is wherever you are facing now.' },
  calibration: { title: 'Calibration', icon: 'hand', text: 'Hold your right hand still at each spot it shows. It learns how far you can reach.' },

  // the coach (ui/coach.js): offered when someone looks stuck, not after an action
  audioWaiting: { kind: 'hint', title: 'Click to hear it', icon: 'headphones', text: 'Your browser keeps the sound off until you click once. Click anywhere on the page to start it.' },
  paused: { kind: 'hint', title: 'The music is paused', icon: 'play', text: 'Press the yellow pause/play button at the top, or Space, to hear the sounds move around you.' },
  missedBall: { kind: 'hint', title: 'Grab the ball itself', icon: 'mouse', text: 'Press right on a coloured ball, then drag. The pointer turns into a hand when you are over one.' },
  firstMove: { kind: 'hint', title: 'Move a sound', icon: 'sounds', text: 'Drag a coloured ball, or pinch it with your right hand if the camera is on. Where you put it is where you hear it.' },
  headphones: { kind: 'hint', title: 'Wear headphones', icon: 'headphones', text: 'The 3D effect needs headphones. On speakers, press S for plain stereo.' },
  shape: { kind: 'hint', title: 'Shape the sound', icon: 'sliders', text: 'Hover Tone on the right to change the picked sound, or open Mix on the left for the whole song.' },
  ownMusic: { kind: 'hint', title: 'Play your own music', icon: 'plus', text: 'Press + by the track name or drop an audio file here. For Spotify or YouTube, press Play at the top right.' },
};

/**
 * @param {{storage?: {getItem(k:string):string|null, setItem(k:string,v:string):void} | null}} [o]
 */
export function createTips({ storage = null } = {}) {
  let seen = new Set();
  try {
    const raw = storage?.getItem(TIPS_KEY);
    if (raw) seen = new Set(JSON.parse(raw));
  } catch { /* unreadable: start fresh */ }
  const save = () => {
    try { storage?.setItem(TIPS_KEY, JSON.stringify([...seen])); } catch { /* storage blocked */ }
  };
  return {
    /** The tip ({ title, text, icon }) the first time `id` is asked for, then null. Unknown ids are always null. */
    take(id) {
      if (!id || !TIPS[id] || seen.has(id)) return null;
      seen.add(id);
      save();
      return TIPS[id];
    },
    has: (id) => seen.has(id),
    /** Show every tip again (Setup → More → Quick tour). */
    reset() {
      seen = new Set();
      save();
    },
  };
}
