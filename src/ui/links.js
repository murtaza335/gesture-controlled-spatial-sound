// Plain-words helpers and the "connected features" rules (UX_PLAN.md §6). Pure: no DOM, no audio.
// The picked sound is `store.state.focusedSourceId`; every panel reads it, so picking once picks everywhere.

import { spinnerIds } from '../mapping/spin.js';

/** Where a sound is, in words: "Front-left". Azimuth is in degrees, 0 = straight ahead, negative = left. */
export function directionWord(az) {
  const a = Math.abs(az);
  const side = az < 0 ? 'left' : 'right';
  if (a <= 15) return 'Front';
  if (a <= 60) return `Front-${side}`;
  if (a <= 110) return side === 'left' ? 'Left' : 'Right';
  if (a <= 165) return `Back-${side}`;
  return 'Behind you';
}

/** "Front-left · 1.2 m", with ", high" or ", low" when it is clearly above or below ear level. */
export function placeText(s) {
  if (!s) return '';
  const h = s.el >= 20 ? ', high' : s.el <= -15 ? ', low' : '';
  return `${directionWord(s.az)}${h} · ${s.dist.toFixed(1)} m`;
}

/** The status chip for how you hear: what is on, in plain words. */
export function listenChip(st) {
  if (st.spatialMode === 'stereo') return { icon: 'speaker', label: 'Stereo' };
  return { icon: 'headphones', label: st.outputMode === 'speakers' ? '3D · club speakers' : '3D sound' };
}

/** The status chip for how you control: mouse, hands or head. */
export function controlChip(st) {
  if (st.head?.enabled) return { icon: 'head', label: 'Head' };
  if (st.inputMode === 'camera') return { icon: 'hand', label: 'Hands' };
  return { icon: 'mouse', label: 'Mouse' };
}

/**
 * The club speakers need 3D sound and the club room. Returns what is missing so the interface can offer to fix it,
 * or null when the choice is fine.
 */
export function speakersNeed(st) {
  const need = [];
  if (st.spatialMode !== 'hrtf') need.push('3D sound');
  if (st.world !== 'dj') need.push('the DJ Space room');
  return need.length ? need : null;
}

/**
 * Cross-feature follow-ups for a store change: returns the extra things the interface should do, as plain data,
 * so the rules can be tested without a page. `prev` and `next` are store states (or just the fields that matter).
 */
export function followUps(prev, next) {
  const out = [];
  if (!prev.head?.enabled && next.head?.enabled) out.push({ type: 'toast', text: 'Head control on. Look to listen is now available in Setup.' });
  if (next.outputMode === 'speakers' && prev.outputMode !== 'speakers') {
    const need = speakersNeed(next);
    if (need) out.push({ type: 'offer', text: `The club speakers need ${need.join(' and ')}.`, fix: { spatialMode: 'hrtf', world: 'dj' } });
  }
  if (prev.world === 'dj' && next.world !== 'dj' && next.outputMode === 'speakers') out.push({ type: 'set', patch: { outputMode: 'orbs' }, text: 'Back to each sound in its own spot: the club speakers only exist in the DJ Space.' });
  return out;
}

/** Is this sound in the orbit right now? (False whenever the orbit is off.) */
export function orbitsNow(spin, sources, focusedId, id) {
  return !!spin.on && spinnerIds(spin, sources, focusedId, null).includes(id);
}

/**
 * The spin patch for the picked sound's Orbit button: take this one sound in or out of the orbit and leave the
 * others as they are. Switching to "chosen" keeps whoever was orbiting, so nothing else changes.
 */
export function toggleOrbitPatch(spin, sources, focusedId, id) {
  // while the orbit is off nobody is orbiting, so the first click starts it for this one sound only
  const now = new Set(spin.on ? spinnerIds(spin, sources, focusedId, null) : []);
  if (now.has(id)) now.delete(id); else now.add(id);
  return { on: now.size > 0, who: 'chosen', ids: [...now] };
}
