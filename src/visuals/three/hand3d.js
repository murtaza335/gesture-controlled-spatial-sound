import { HAND_CONNECTIONS } from '../../gestures/features.js';
import { landmarkOffsets } from '../../mapping/handPlace.js';

const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

/**
 * A glowing 3D hand: 21 points and the lines between them, at the place the hand points to in the room.
 * It faces the viewer (it takes the camera's turn) and keeps the same size on screen wherever it is.
 */
export function createHand3d(THREE, scene) {
  const group = new THREE.Group();
  const pts = new Float32Array(21 * 3);
  const segs = new Float32Array(HAND_CONNECTIONS.length * 2 * 3);

  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pts, 3));
  pg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 5);
  const pointMat = new THREE.PointsMaterial({ color: 0xbfe6ff, size: 0.045, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  const points = new THREE.Points(pg, pointMat);

  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.BufferAttribute(segs, 3));
  lg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 5);
  const lineMat = new THREE.LineBasicMaterial({ color: 0x7fc4ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const lines = new THREE.LineSegments(lg, lineMat);
  points.frustumCulled = false;
  lines.frustumCulled = false;

  group.add(lines, points);
  group.visible = false;
  scene.add(group);

  const idle = new THREE.Color(0x7fc4ff);
  const held = new THREE.Color(0xffc27a);
  const tint = new THREE.Color();
  let alpha = 0;
  let glow = 0;

  return {
    /**
     * @param {{lm:{x:number,y:number,z:number}[]|null, at:{x:number,y:number,z:number}|null, camera:any, distance:number, holding:boolean, dt:number}} f
     * `at` is the hand's place in scene units; `distance` is how far that is from the camera.
     */
    update({ lm, at, camera, distance, holding, dt }) {
      const show = !!(lm && at);
      alpha = damp(alpha, show ? 1 : 0, show ? 20 : 8, dt);
      group.visible = alpha > 0.01;
      if (!group.visible || !show) return;
      glow = damp(glow, holding ? 1 : 0, 14, dt);
      // the hand's width on screen stays about the same wherever it is
      const size = Math.max(0.3, distance) * 0.55;
      const off = landmarkOffsets(lm, size);
      for (let i = 0; i < 21; i++) pts.set([off[i].x, off[i].y, off[i].z], i * 3);
      let k = 0;
      for (const [a, b] of HAND_CONNECTIONS) {
        segs.set([off[a].x, off[a].y, off[a].z, off[b].x, off[b].y, off[b].z], k);
        k += 6;
      }
      pg.attributes.position.needsUpdate = true;
      lg.attributes.position.needsUpdate = true;
      group.position.set(at.x, at.y, at.z);
      group.quaternion.copy(camera.quaternion); // x right, y up, z towards the viewer
      pointMat.size = 0.045 * Math.max(0.3, distance) * 0.9;
      tint.copy(idle).lerp(held, glow);
      pointMat.color.copy(tint).multiplyScalar(1.6 + glow);
      lineMat.color.copy(tint);
      pointMat.opacity = alpha * (0.8 + 0.2 * glow);
      lineMat.opacity = alpha * (0.45 + 0.4 * glow);
    },
    dispose() {
      scene.remove(group);
      pg.dispose();
      lg.dispose();
      pointMat.dispose();
      lineMat.dispose();
    },
  };
}
