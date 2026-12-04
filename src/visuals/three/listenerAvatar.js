/**
 * The listener (DJ_PLAN.md D5): a shaped head with a simple face, hair at the back, neck and shoulders, and over-ear
 * headphones whose cups glow with the level in each ear. Faces -Z (the same way the sounds' "front" is).
 * A soft floor shadow and a cone of light show where the face points. All procedural; no textures to download.
 *
 *   const a = createListenerAvatar(THREE, { floorY })
 *   scene.add(a.group)
 *   a.update({ pose, show, settings, levels, t })   // every frame
 */

const RAD = Math.PI / 180;
export const SKIN = { light: '#f2cfb3', warm: '#e0ac84', tan: '#c68642', brown: '#8d5524', deep: '#5a3825' };

/** Adds a rim light (brighter edges) to a standard material, so the figure stands out against dark rooms. */
function rimLight(THREE, material, uRim, strength = 1) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRim = uRim;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uRim;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float rimF = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 2.4);
        totalEmissiveRadiance += uRim * rimF * ${strength.toFixed(2)};`,
      );
  };
  material.customProgramCacheKey = () => `rim${strength}`;
  return material;
}

function radialTexture(THREE, size, stops) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [at, col] of stops) grad.addColorStop(at, col);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** A fan of light on the floor pointing -Z (drawn on a canvas: bright near the head, fading with distance and to the sides). */
function fanTexture(THREE) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 256, 0, 0); // bottom = at the head, top = far away
  grad.addColorStop(0, 'rgba(255,255,255,0.9)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(64, 250);
  g.lineTo(2, 6);
  g.lineTo(126, 6);
  g.closePath();
  g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createListenerAvatar(THREE, { floorY = -1.1, reducedMotion = false } = {}) {
  const group = new THREE.Group(); // goes in the scene
  const body = new THREE.Group(); // the figure, scaled by the user's size setting
  const headPivot = new THREE.Group(); // turns with the head pose
  const ground = new THREE.Group(); // the shadow and the facing cone: on the floor, not scaled with the figure
  group.add(body, ground);
  body.add(headPivot);

  const rim = { value: new THREE.Color(0.18, 0.28, 0.5) };
  const skinMat = rimLight(THREE, new THREE.MeshStandardMaterial({ color: SKIN.warm, roughness: 0.55, metalness: 0.02 }), rim, 1.0);
  const hairMat = rimLight(THREE, new THREE.MeshStandardMaterial({ color: 0x4a4266, emissive: 0x2a2440, roughness: 0.7 }), rim, 0.9);
  const shirtMat = rimLight(THREE, new THREE.MeshStandardMaterial({ color: 0x56639c, emissive: 0x242b52, roughness: 0.8 }), rim, 1.0);
  const phonesMat = rimLight(THREE, new THREE.MeshStandardMaterial({ color: '#3b4a8c', roughness: 0.35, metalness: 0.4 }), rim, 1.2);
  const padMat = new THREE.MeshStandardMaterial({ color: 0x15161d, roughness: 0.9 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x14121a, roughness: 0.6 });
  const capL = new THREE.MeshStandardMaterial({ color: 0x0b0d14, emissive: new THREE.Color('#19e6ff'), emissiveIntensity: 0.2, roughness: 0.4 });
  const capR = new THREE.MeshStandardMaterial({ color: 0x0b0d14, emissive: new THREE.Color('#ff26b3'), emissiveIntensity: 0.2, roughness: 0.4 });

  const hiSeg = { head: 32, round: 24 };
  const geos = []; // for dispose
  const mesh = (geo, mat, parent = headPivot) => {
    geos.push(geo);
    const m = new THREE.Mesh(geo, mat);
    parent.add(m);
    return m;
  };

  // ----- head: a lathe profile (chin → crown), slightly squashed side to side, with a nose and eyes -----
  const profile = [[0.0, -0.3], [0.1, -0.29], [0.17, -0.24], [0.215, -0.15], [0.235, -0.02], [0.245, 0.08], [0.235, 0.18], [0.19, 0.27], [0.1, 0.32], [0.0, 0.335]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  const head = mesh(new THREE.LatheGeometry(profile, hiSeg.head), skinMat);
  head.scale.set(0.95, 1, 1.08);

  const nose = mesh(new THREE.ConeGeometry(0.038, 0.1, 14), skinMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, -0.015, -0.28);
  const eyes = [-1, 1].map((sx) => {
    const eye = mesh(new THREE.SphereGeometry(0.026, 12, 10), darkMat);
    eye.position.set(sx * 0.085, 0.065, -0.232);
    return eye;
  });
  const brow = mesh(new THREE.BoxGeometry(0.2, 0.012, 0.02), darkMat);
  brow.position.set(0, 0.115, -0.238);
  const mouth = mesh(new THREE.BoxGeometry(0.075, 0.012, 0.012), darkMat);
  mouth.position.set(0, -0.12, -0.232);
  // hair covers the back and top of the head, so front and back are obvious at a glance
  const hair = mesh(new THREE.SphereGeometry(0.262, hiSeg.round, 16, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
  hair.position.set(0, 0.035, 0.035);
  hair.scale.set(0.95, 1.0, 1.06);
  hair.rotation.x = 0.35; // tilted back: the forehead stays clear
  const ears = [-1, 1].map((sx) => {
    const ear = mesh(new THREE.SphereGeometry(0.05, 12, 10), skinMat);
    ear.scale.set(0.45, 1, 0.7);
    ear.position.set(sx * 0.235, -0.01, 0.01);
    return ear;
  });

  // ----- neck and shoulders (these do not turn with the head) -----
  const neck = mesh(new THREE.CylinderGeometry(0.085, 0.1, 0.2, 18), skinMat, body);
  neck.position.set(0, -0.38, 0.015);
  const shoulders = mesh(new THREE.SphereGeometry(0.36, 28, 16), shirtMat, body);
  shoulders.scale.set(1.32, 0.42, 0.78);
  shoulders.position.set(0, -0.66, 0.03);

  // ----- headphones: band, yokes, cups, cushions; the cup caps glow with each ear's level -----
  const band = mesh(new THREE.TorusGeometry(0.29, 0.016, 10, 48, Math.PI), phonesMat);
  band.scale.set(1, 1.2, 1);
  band.position.y = 0.02;
  const bandPad = mesh(new THREE.TorusGeometry(0.287, 0.021, 8, 16, Math.PI * 0.32), padMat);
  bandPad.scale.set(1, 1.2, 1);
  bandPad.position.y = 0.02;
  bandPad.rotation.z = Math.PI / 2 - Math.PI * 0.16; // centred on the top
  const cups = [-1, 1].map((sx) => {
    const g = new THREE.Group();
    g.position.set(sx * 0.3, -0.01, 0.01);
    headPivot.add(g);
    const shell = mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.07, 28), phonesMat, g);
    shell.rotation.z = Math.PI / 2;
    const cushion = mesh(new THREE.TorusGeometry(0.085, 0.024, 10, 28), padMat, g);
    cushion.rotation.y = Math.PI / 2;
    cushion.position.x = -sx * 0.04;
    const cap = mesh(new THREE.CylinderGeometry(0.066, 0.066, 0.012, 24), sx < 0 ? capL : capR, g);
    cap.rotation.z = Math.PI / 2;
    cap.position.x = sx * 0.039;
    const yoke = mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.16, 8), phonesMat, g);
    yoke.position.set(0, 0.09, 0);
    return g;
  });

  // ----- on the floor: contact shadow and the facing cone -----
  const shadowTex = radialTexture(THREE, 128, [[0, 'rgba(0,0,0,0.65)'], [0.6, 'rgba(0,0,0,0.25)'], [1, 'rgba(0,0,0,0)']]);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.95, 32), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = floorY + 0.012;
  const fanTex = fanTexture(THREE);
  const cueMat = new THREE.MeshBasicMaterial({ map: fanTex, color: new THREE.Color(0.1, 0.9, 1), transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const cue = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.2), cueMat);
  cue.rotation.x = -Math.PI / 2;
  cue.position.set(0, floorY + 0.02, -1.1); // starts at the head, runs forward (-Z)
  const cueYaw = new THREE.Group(); // turns with the yaw only
  cueYaw.add(cue);
  ground.add(shadow, cueYaw);
  geos.push(shadow.geometry, cue.geometry);

  // ----- settings -----
  let appliedKey = '';
  function apply(settings, colorA, colorB) {
    const key = `${settings.scale}|${settings.skin}|${settings.phones}|${settings.faceCue}|${colorA}|${colorB}`;
    if (key === appliedKey) return;
    appliedKey = key;
    body.scale.setScalar(settings.scale);
    const shadowScale = 0.8 + settings.scale * 0.5;
    shadow.scale.setScalar(shadowScale);
    skinMat.color.set(SKIN[settings.skin] ?? SKIN.warm);
    skinMat.emissive.copy(skinMat.color).multiplyScalar(0.3); // a faint glow of its own, so it reads in dark rooms
    phonesMat.color.set(settings.phones);
    phonesMat.emissive.copy(phonesMat.color).multiplyScalar(0.35);
    capL.emissive.set(colorA);
    capR.emissive.set(colorB);
    cueMat.color.set(colorA).multiplyScalar(1.4);
    cueYaw.visible = !!settings.faceCue;
    cue.scale.setScalar(0.7 + settings.scale * 0.3);
    cue.position.z = -(0.5 + settings.scale * 0.5) * 1.1;
    rim.value.set(colorA).lerp(new THREE.Color('#ffffff'), 0.25).multiplyScalar(0.55);
  }

  let l = 0;
  let r = 0;
  return {
    group,
    /** The figure's parts, for tests and for the picture-in-picture camera. */
    parts: { head, cups, nose, eyes, hair, band, shoulders, headPivot, body },
    /**
     * @param {{pose:{yaw:number,pitch:number,roll:number}|null, show:boolean, settings:object, colorA:string, colorB:string, levels:{l:number,r:number}, dt:number}} o
     */
    update({ pose, show, settings, colorA, colorB, levels, dt }) {
      group.visible = show;
      if (!show) return;
      apply(settings, colorA, colorB);
      headPivot.rotation.order = 'YXZ';
      headPivot.rotation.set(pose ? pose.pitch * RAD : 0, pose ? -pose.yaw * RAD : 0, pose ? -pose.roll * RAD : 0);
      cueYaw.rotation.y = pose ? -pose.yaw * RAD : 0;
      const k = 1 - Math.exp(-14 * dt);
      l += (levels.l - l) * k;
      r += (levels.r - r) * k;
      capL.emissiveIntensity = 0.2 + Math.min(1, l * 2.2) * 2.6 * (reducedMotion ? 0.5 : 1);
      capR.emissiveIntensity = 0.2 + Math.min(1, r * 2.2) * 2.6 * (reducedMotion ? 0.5 : 1);
    },
    /** Low detail: no cushions or brow, still clearly a head with headphones. */
    setDetail(low) {
      brow.visible = !low;
      mouth.visible = !low;
      bandPad.visible = !low;
      cups.forEach((g) => { g.children[1].visible = !low; g.children[3].visible = !low; });
    },
    dispose() {
      for (const g of geos) g.dispose();
      for (const m of [skinMat, hairMat, shirtMat, phonesMat, padMat, darkMat, capL, capR, cueMat]) m.dispose();
      shadowTex.dispose();
      fanTex.dispose();
    },
  };
}
