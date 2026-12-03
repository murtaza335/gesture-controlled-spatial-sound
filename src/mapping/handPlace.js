// Putting the hand into the 3D room. Pure: no DOM, no Three.js.

import { wrapAz } from './placement.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const PALM = [0, 5, 9, 13, 17];
const ASPECT = 4 / 3; // the camera image

/**
 * The hand cursor ({az, el, dist}) is measured against the camera on the desk, i.e. against the screen.
 * The room turns when the person looks around, so add the view's turn to get the direction in the room.
 * Uses the same `view.camera` ({yaw, pitch}, degrees) that the picture and the ears use.
 */
export function cursorToRoom(cursor, camera) {
  return { ...cursor, az: wrapAz(cursor.az + (camera?.yaw ?? 0)), el: clamp(cursor.el + (camera?.pitch ?? 0), -89, 89) };
}

/**
 * The 21 landmarks (image coordinates: x right, y down, z towards the camera is negative) → points in metres-ish
 * units around the palm centre: x right, y up, z towards the viewer. `size` is the hand's width in the same units
 * as the result (the picture's x spans `size` for one image width).
 * @param {{x:number,y:number,z:number}[]} lm
 * @returns {{x:number,y:number,z:number}[]}
 */
export function landmarkOffsets(lm, size = 1) {
  let cx = 0;
  let cy = 0;
  let cz = 0;
  for (const i of PALM) {
    cx += lm[i].x;
    cy += lm[i].y;
    cz += lm[i].z ?? 0;
  }
  cx /= PALM.length;
  cy /= PALM.length;
  cz /= PALM.length;
  return lm.map((p) => ({
    x: (p.x - cx) * ASPECT * size,
    y: -(p.y - cy) * size,
    z: -((p.z ?? 0) - cz) * ASPECT * size,
  }));
}
