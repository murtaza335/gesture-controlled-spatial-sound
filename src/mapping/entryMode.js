// The three ways into immersive mode (pure).
export const ENTRY_MODES = [
  { id: 'head', label: 'Head', text: 'Look around by turning your head. Move sounds with the mouse. Needs the camera.' },
  { id: 'hands', label: 'Hands', text: 'Grab sounds with your hands. Look around with the mouse. Needs the camera.' },
  { id: 'mouse', label: 'Mouse only', text: 'Drag a sound to move it, drag empty space to look. No camera needed.' },
];

export const ENTRY_STORAGE_KEY = 'gsam.entryMode';

/** Any stored value → a valid mode id. Unknown or missing values become 'mouse', the one that always works. */
export function normalizeEntry(v) {
  return ENTRY_MODES.some((m) => m.id === v) ? v : 'mouse';
}

/** Modes that need the camera. */
export const needsCamera = (id) => id === 'head' || id === 'hands';
