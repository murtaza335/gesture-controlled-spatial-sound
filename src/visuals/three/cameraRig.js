import { CONFIG } from '../../config.js';
import { fovFor } from '../../mapping/viewPose.js';

export const SCALE = 0.9; // metres → scene units
const RAD = Math.PI / 180;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (u) => u * u * (3 - 2 * u);

/**
 * Puts the camera where `view` (mapping/viewPose.js) says. Outside: a slow drift above and behind the listener.
 * Inside: at the listener's eye, looking along view.camera. Both use the same yaw as the audio listener's camera part.
 */
export function createCameraRig(THREE, camera) {
  const IN = CONFIG.HEAD.INSIDE;
  const target = new THREE.Vector3();
  const outLook = new THREE.Vector3(0, 0.2, -1);
  return {
    /** @returns {number} eased inside amount 0..1 */
    update(t, view, aspect, reducedMotion) {
      const e = smooth(view.inside);
      const c = view.camera;
      const yaw = c.yaw * RAD;
      const pitch = c.pitch * RAD;
      const ix = c.x * SCALE;
      const iy = IN.EYE_Y + c.y * SCALE;
      const iz = c.z * SCALE;
      const dir = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
      const drift = reducedMotion ? 0 : Math.sin(t * 0.12) * 0.35;
      camera.position.set(lerp(drift, ix, e), lerp(2.3, iy, e), lerp(4.8, iz, e));
      target.set(lerp(outLook.x, ix + dir[0] * 5, e), lerp(outLook.y, iy + dir[1] * 5, e), lerp(outLook.z, iz + dir[2] * 5, e));
      camera.up.set(0, 1, 0);
      camera.lookAt(target);
      const fov = lerp(IN.OUT_FOV, fovFor(aspect, CONFIG.HEAD.VIEW), e);
      if (Math.abs(camera.fov - fov) > 0.01) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
      camera.updateMatrixWorld();
      return e;
    },
  };
}
