// Cloning a sound: where the copy goes and what it is called. Pure: no DOM, no audio.

import { sphericalToCartesian } from '../mapping/handToAudio.js';

export const MAX_SOURCES = 12; // original stems + clones; every sound costs one HRTF panner
export const CLONE_ID_BASE = 200; // clone ids start here (stem ids are small; deck ids are reserved at 0 and 100)

/** Straight-line distance in metres between two sounds' places. */
function gap(a, b) {
  const p = sphericalToCartesian(a.az, a.el, a.dist);
  const q = sphericalToCartesian(b.az, b.el, b.dist);
  return Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
}

/** A small repeatable random number generator, so tests can pin the result. */
export function seededRandom(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * The emptiest spot: tries many places inside `range` and keeps the one furthest from every existing sound.
 * @param {{az:number,el:number,dist:number}[]} existing
 * @param {{azMin:number,azMax:number,elMin:number,elMax:number,distMin:number,distMax:number}} range
 * @returns {{az:number, el:number, dist:number}}
 */
export function scatterPosition(existing, range, rng = Math.random, tries = 48) {
  // keep copies in a comfortable listening band rather than the extreme edges
  const d0 = Math.max(range.distMin, 1);
  const d1 = Math.min(range.distMax, 3.5);
  let best = null;
  for (let i = 0; i < tries; i++) {
    const cand = {
      az: range.azMin + rng() * (range.azMax - range.azMin),
      el: range.elMin * 0.3 + rng() * (range.elMax * 0.6 - range.elMin * 0.3),
      dist: d0 + rng() * Math.max(0, d1 - d0),
    };
    const nearest = existing.length ? Math.min(...existing.map((s) => gap(cand, s))) : Infinity;
    if (!best || nearest > best.nearest) best = { cand, nearest };
  }
  return best.cand;
}

/** "Drums" → "Drums 2", then "Drums 3": the lowest number not used yet. */
export function cloneName(name, sources) {
  const base = name.replace(/\s+\d+$/, '');
  const used = new Set(sources.map((s) => s.name));
  for (let n = 2; ; n++) {
    const candidate = `${base} ${n}`;
    if (!used.has(candidate)) return candidate;
  }
}

/** The next free id for a clone. */
export function nextCloneId(sources) {
  return Math.max(CLONE_ID_BASE - 1, ...sources.map((s) => s.id)) + 1;
}
