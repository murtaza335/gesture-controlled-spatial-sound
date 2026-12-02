/**
 * The one instruction line at the bottom of the screen (UI_PLAN.md step 4).
 * Wording follows the input in use: a mouse user is never told to "pinch".
 * `s`: { mode: 'camera' | 'mouse', adjusting: string | null (setting label), grabbed: string | null,
 *        hasCursor: boolean, hover: string | null }
 * Returns { text, active } where `active` highlights the line while the user is mid-action.
 */
export function hintFor(s) {
  const mouse = s.mode === 'mouse';
  if (s.adjusting) {
    return {
      text: mouse ? `Changing ${s.adjusting}: move the mouse up / down` : `Changing ${s.adjusting}: move your left hand up / down`,
      active: true,
    };
  }
  if (s.grabbed) {
    return { text: mouse ? `Moving ${s.grabbed}: let go to drop it` : `Moving ${s.grabbed}: open your hand to drop it`, active: true };
  }
  if (!s.hasCursor) {
    return { text: mouse ? 'Move the mouse over the stage, then drag a sound' : 'Show your right hand to the camera', active: false };
  }
  if (s.hover) {
    return { text: mouse ? `Press and drag to move ${s.hover}` : `Pinch to grab ${s.hover}`, active: true };
  }
  return { text: mouse ? 'Move onto a sound, then press and drag' : 'Move closer to a sound, then pinch', active: false };
}
