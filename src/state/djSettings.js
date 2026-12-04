// Every DJ setting in one place (DJ_PLAN.md §2 "Saving"): its range, its default, and the rule for what counts as valid.
// Pure apart from load()/save(), which take the storage as an argument so tests don't need a browser.
//
//   sanitize(anything) → a complete, valid settings object (bad or missing entries fall back to their default)
//   update(current, patch) → sanitize(deepMerge(current, patch))

export const STORAGE_KEY = 'gsam.dj';
export const MIXES_KEY = 'gsam.djmixes';

const num = (def, min, max) => ({ t: 'num', def, min, max });
const bool = (def) => ({ t: 'bool', def });
const oneOf = (def, values) => ({ t: 'enum', def, values });
const color = (def) => ({ t: 'color', def });
const ids = () => ({ t: 'ids', def: [] }); // sound ids (small whole numbers)
const flags = () => ({ t: 'flags', def: {} }); // { name: boolean }
const cues = () => ({ t: 'cues', def: {} }); // { trackName: [seconds | null × 4] }

export const STYLES = ['neon', 'realistic', 'warehouse', 'disco', 'rooftop'];
export const PALETTES = ['cyber', 'sunset', 'acid', 'ice', 'mono', 'tungsten', 'custom'];
export const ECHO_BEATS = ['1/8', '1/4', '1/2', '1', '2'];
export const SKINS = ['light', 'warm', 'tan', 'brown', 'deep'];

export const SCHEMA = {
  speed: num(1, 0.5, 2),
  vis: {
    sens: num(1, 0.25, 3),
    gate: num(0, 0, 0.2),
    smoothing: oneOf('normal', ['fast', 'normal', 'slow']),
    auto: bool(false),
    trim: { bass: num(1, 0, 2), mid: num(1, 0, 2), high: num(1, 0, 2) },
    lowMid: num(145, 80, 300), // Hz: where Bass ends and Mid begins
    midHigh: num(2500, 1000, 6000), // Hz: where Mid ends and High begins
    layers: flags(), // layer id → shown (missing = shown)
    miniLegend: bool(false),
  },
  spin: {
    on: bool(false),
    lapS: num(20, 4, 120),
    dir: oneOf('cw', ['cw', 'ccw']),
    who: oneOf('all', ['all', 'focused', 'chosen']),
    ids: ids(),
    sync: oneOf('off', ['off', '1', '2', '4', '8']), // bars per lap, from the tempo
    heightWave: bool(false),
    distBreathe: bool(false),
    whilePaused: bool(false),
  },
  room: {
    style: oneOf('neon', STYLES),
    palette: oneOf('cyber', PALETTES),
    colorA: color('#19e6ff'),
    colorB: color('#ff26b3'),
    accent: color('#4dff59'),
    followMusic: bool(false),
    lightLevel: num(1, 0, 2),
    neonLevel: num(1, 0, 2),
    haze: num(1, 0, 2),
    floor: oneOf('auto', ['auto', 'tiles', 'grid', 'lit', 'plain']),
    comp: flags(), // component id → on (missing = the style's default)
    crowd: num(0.6, 0, 1),
    screenMode: oneOf('spectrum', ['spectrum', 'wave', 'pattern']),
    listener: {
      scale: num(1.6, 1, 2.5),
      skin: oneOf('warm', SKINS),
      phones: color('#3b4a8c'),
      faceCue: bool(true),
      pip: bool(false),
    },
  },
  mixer: {
    low: num(0, -24, 6), // dB
    mid: num(0, -24, 6),
    high: num(0, -24, 6),
    kill: { low: bool(false), mid: bool(false), high: bool(false) },
    filter: num(0, -1, 1), // 0 = off, − = low-pass sweep, + = high-pass sweep
    res: num(1, 0.5, 12),
    echoMix: num(0, 0, 1),
    echoBeats: oneOf('1/4', ECHO_BEATS),
    echoMs: num(375, 50, 1500), // used when the tempo is unknown
    echoFb: num(0.4, 0, 0.9),
    flangMix: num(0, 0, 1),
    flangRate: num(0.4, 0.05, 5),
    flangDepth: num(0.5, 0, 1),
    width: num(1, 0, 1.5),
    bpm: num(0, 0, 300), // 0 = unknown (demo tracks bring their own)
    cues: cues(),
  },
};

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const isLeaf = (n) => typeof n.t === 'string';
const HEX = /^#[0-9a-fA-F]{6}$/;
const KEY = /^[a-zA-Z0-9_-]{1,24}$/;

function clean(node, raw) {
  switch (node.t) {
    case 'num': {
      const v = typeof raw === 'number' && Number.isFinite(raw) ? raw : node.def;
      return Math.min(node.max, Math.max(node.min, v));
    }
    case 'bool': return typeof raw === 'boolean' ? raw : node.def;
    case 'enum': return node.values.includes(raw) ? raw : node.def;
    case 'color': return typeof raw === 'string' && HEX.test(raw) ? raw.toLowerCase() : node.def;
    case 'ids': return Array.isArray(raw) ? [...new Set(raw.filter((n) => Number.isInteger(n) && n >= 0 && n < 1000))].slice(0, 16) : [];
    case 'flags': {
      const out = {};
      if (isObj(raw)) for (const [k, v] of Object.entries(raw)) if (KEY.test(k) && typeof v === 'boolean' && Object.keys(out).length < 40) out[k] = v;
      return out;
    }
    case 'cues': {
      const out = {};
      if (isObj(raw)) {
        for (const [name, list] of Object.entries(raw)) {
          if (!name || name.length > 60 || !Array.isArray(list) || Object.keys(out).length >= 30) continue;
          out[name] = Array.from({ length: 4 }, (_, i) => (typeof list[i] === 'number' && Number.isFinite(list[i]) && list[i] >= 0 ? list[i] : null));
        }
      }
      return out;
    }
    default: return node.def;
  }
}

function build(schema, raw) {
  const out = {};
  for (const [k, node] of Object.entries(schema)) {
    out[k] = isLeaf(node) ? clean(node, isObj(raw) ? raw[k] : undefined) : build(node, isObj(raw) ? raw[k] : undefined);
  }
  return out;
}

/** A complete settings object, with every entry valid. Accepts anything (null, an old save, junk). */
export function sanitize(raw) {
  return build(SCHEMA, raw);
}

export function defaults() {
  return sanitize(null);
}

function merge(a, b) {
  if (!isObj(b)) return b;
  const out = isObj(a) ? { ...a } : {};
  for (const [k, v] of Object.entries(b)) out[k] = isObj(v) && isObj(out[k]) ? merge(out[k], v) : v;
  return out;
}

/** The current settings with `patch` applied (nested objects are merged), then checked again. */
export function update(current, patch) {
  return sanitize(merge(current, patch));
}

function store(storage) {
  if (storage) return storage;
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

export function load(storage) {
  try {
    const raw = store(storage)?.getItem(STORAGE_KEY);
    const s = sanitize(raw ? JSON.parse(raw) : null);
    s.spin.on = false; // sounds never start whirling by themselves on a new visit
    return s;
  } catch {
    return defaults();
  }
}

export function save(settings, storage) {
  try { store(storage)?.setItem(STORAGE_KEY, JSON.stringify(settings)); } catch { /* storage blocked: settings just won't persist */ }
}

/** Saved mixes (the "look and sound" parts only: not the room style or the listener). */
export function mixSubset(settings) {
  const s = sanitize(settings);
  return { speed: s.speed, vis: s.vis, spin: s.spin, mixer: { ...s.mixer, cues: {} } };
}

export function loadMixes(storage) {
  try {
    const raw = JSON.parse(store(storage)?.getItem(MIXES_KEY) ?? '[]');
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((m) => isObj(m) && typeof m.name === 'string' && m.name.trim())
      .slice(0, 12)
      .map((m) => ({ name: m.name.trim().slice(0, 24), settings: mixSubset(m.settings) }));
  } catch {
    return [];
  }
}

export function saveMixes(list, storage) {
  try { store(storage)?.setItem(MIXES_KEY, JSON.stringify(list.slice(0, 12))); } catch { /* ignore */ }
}
