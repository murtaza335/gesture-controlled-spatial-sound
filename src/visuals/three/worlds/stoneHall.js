/**
 * World: Stone Hall. A long nave with a row of columns down each side that fade into haze, a tiled floor that glows
 * under each sound, and slanting light shafts from high windows that swell with the music.
 * The listener is at the origin facing -Z, near the entrance; the hall runs ahead.
 * Columns and shafts are instanced (one draw call each). All procedural.
 * `audio` = { bass, mid, high, hit, hitAge, wave, bands } as for the other worlds.
 */
export const FLOOR_Y = -1.1;
const MAX_SRC = 12; // matches MAX_SOURCES in audio/clones.js
const HAZE = [0.05, 0.047, 0.06];
const WARM = [1.0, 0.82, 0.55];
const COLUMNS_PER_SIDE = 9;
const SHAFTS = 8;
const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

const FLOOR_VERT = /* glsl */ `
varying vec3 vW;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const FLOOR_FRAG = /* glsl */ `
uniform float uTime; uniform vec3 uHaze; uniform vec3 uWarm; uniform vec3 uCam; uniform float uLight; uniform vec4 uSrc[${MAX_SRC}];
varying vec3 vW;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 c = vec3(0.030, 0.028, 0.036);
  // stone slabs: a joint every 2 m, each slab a touch different
  vec2 cell = floor(vW.xz * 0.5);
  c *= 0.85 + 0.3 * hash(cell);
  vec2 g = abs(fract(vW.xz * 0.5) - 0.5);
  c += vec3(0.020) * smoothstep(0.012, 0.0, 0.5 - max(g.x, g.y));
  // a darker runner down the middle
  c = mix(c, vec3(0.05, 0.016, 0.02), smoothstep(1.5, 1.1, abs(vW.x)) * 0.55);
  // pools of window light on the floor, brighter with the music
  float pool = 0.0;
  for (int i = 0; i < 4; i++) {
    float z = -5.0 - float(i) * 9.0;
    pool += exp(-(pow(abs(vW.x) - 3.2, 2.0) * 0.5 + pow(vW.z - z, 2.0) * 0.08));
  }
  c += uWarm * pool * (0.05 + uLight * 0.16);
  // warm glow under each sound
  float glow = 0.0;
  for (int i = 0; i < ${MAX_SRC}; i++) {
    float r = length(vW.xz - uSrc[i].xz);
    glow += uSrc[i].w * exp(-r * 1.2) + 0.015 * step(0.001, abs(uSrc[i].x) + abs(uSrc[i].z)) * exp(-r * 0.8);
  }
  c += uWarm * glow * 0.22;
  float fade = smoothstep(6.0, 42.0, length(vW.xz - uCam.xz));
  c = mix(c, uHaze, fade);
  c += (hash(gl_FragCoord.xy) - 0.5) / 255.0 * 2.0;
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;
const SHELL_FRAG = /* glsl */ `
uniform vec3 uHaze; uniform vec3 uCam; varying vec3 vW;
void main() {
  float h = clamp((vW.y + 1.1) / 15.0, 0.0, 1.0);
  vec3 c = mix(vec3(0.045, 0.042, 0.052), vec3(0.012, 0.011, 0.018), pow(h, 0.7));
  // faint vertical ribs on the walls, like the bays between the columns
  c *= 0.85 + 0.15 * sin(vW.z * 1.25);
  float fade = smoothstep(8.0, 44.0, length(vW.xz - uCam.xz));
  c = mix(c, uHaze, fade);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

export function buildStoneHall(THREE, { reducedMotion = false } = {}) {
  const group = new THREE.Group();
  const haze = new THREE.Color(...HAZE);
  const warm = new THREE.Vector3(...WARM);

  // walls, ceiling and end wall: one inside-out box
  const HALL = { w: 20, d: 56, h: 15, zc: -22 };
  const shellMat = new THREE.ShaderMaterial({
    uniforms: { uHaze: { value: new THREE.Vector3(...HAZE) }, uCam: { value: new THREE.Vector3() } },
    vertexShader: FLOOR_VERT,
    fragmentShader: SHELL_FRAG,
    side: THREE.BackSide,
  });
  const shell = new THREE.Mesh(new THREE.BoxGeometry(HALL.w, HALL.h, HALL.d), shellMat);
  shell.position.set(0, FLOOR_Y + HALL.h / 2, HALL.zc);
  group.add(shell);

  const floorMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uHaze: { value: new THREE.Vector3(...HAZE) },
      uWarm: { value: warm },
      uCam: { value: new THREE.Vector3() },
      uLight: { value: 0 },
      uSrc: { value: Array.from({ length: MAX_SRC }, () => new THREE.Vector4()) },
    },
    vertexShader: FLOOR_VERT,
    fragmentShader: FLOOR_FRAG,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALL.w, HALL.d), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, FLOOR_Y + 0.005, HALL.zc);
  group.add(floor);

  // columns: two rows, one instanced mesh. They fade into the haze through scene fog.
  const COL_H = 12;
  const cols = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.42, 0.5, COL_H, 14),
    new THREE.MeshStandardMaterial({ color: 0x3a3742, roughness: 0.85, metalness: 0.05 }),
    COLUMNS_PER_SIDE * 2,
  );
  cols.frustumCulled = false;
  const m = new THREE.Object3D();
  let ci = 0;
  for (const sx of [-1, 1]) {
    for (let i = 0; i < COLUMNS_PER_SIDE; i++) {
      m.position.set(sx * 5.2, FLOOR_Y + COL_H / 2, 4 - i * 5.2);
      m.updateMatrix();
      cols.setMatrixAt(ci++, m.matrix);
    }
  }
  group.add(cols);

  // light shafts: slanting from high windows, additive, swelling with the music
  const shaftGeo = new THREE.CylinderGeometry(0.3, 1.5, 12, 14, 1, true);
  shaftGeo.translate(0, -6, 0); // apex at the window
  // brightest at the window, thinning towards the floor, with soft edges (no hard outline)
  const shaftMat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Vector3(...WARM) }, uOpacity: { value: 0.2 } },
    vertexShader: /* glsl */ `
      varying float vY; varying vec3 vN; varying vec3 vV;
      void main() {
        vec4 lp = vec4(position, 1.0);
        vec3 nn = normal;
        #ifdef USE_INSTANCING
          lp = instanceMatrix * lp;
          nn = mat3(instanceMatrix) * nn;
        #endif
        vY = position.y;
        vec4 mv = modelViewMatrix * lp;
        vN = normalize(normalMatrix * nn);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uOpacity; varying float vY; varying vec3 vN; varying vec3 vV;
      void main() {
        float edge = pow(abs(dot(normalize(vN), normalize(vV))), 1.8);
        float along = smoothstep(-12.0, -0.5, vY);
        gl_FragColor = vec4(uColor * 1.3, edge * along * uOpacity);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const shafts = new THREE.InstancedMesh(shaftGeo, shaftMat, SHAFTS);
  shafts.frustumCulled = false;
  const shaftObj = new THREE.Object3D();
  for (let i = 0; i < SHAFTS; i++) {
    const side = i % 2 ? 1 : -1;
    shaftObj.position.set(side * 8.4, FLOOR_Y + 11.5, -3 - Math.floor(i / 2) * 9);
    shaftObj.rotation.set(0, 0, -side * 0.62);
    shaftObj.updateMatrix();
    shafts.setMatrixAt(i, shaftObj.matrix);
  }
  group.add(shafts);

  // dust in the light: a few slow motes
  const ND = 180;
  const ds = new Float32Array(ND * 3);
  for (let i = 0; i < ds.length; i++) ds[i] = Math.random() * 2 - 1;
  const dg = new THREE.BufferGeometry();
  dg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ND * 3), 3));
  dg.setAttribute('aSeed', new THREE.BufferAttribute(ds, 3));
  dg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 100);
  const dustMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPx: { value: 30 } },
    vertexShader: /* glsl */ `
      uniform float uTime; uniform float uPx; attribute vec3 aSeed; varying float vA;
      void main() {
        vec3 p = aSeed * vec3(8.0, 5.0, 16.0) + vec3(0.0, 3.0, -10.0);
        p.y = mod(p.y + uTime * 0.05 * (0.4 + abs(aSeed.x)), 8.0) - 1.0;
        p.x += sin(uTime * 0.08 + aSeed.z * 9.0) * 0.5;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vA = 0.3 * smoothstep(26.0, 3.0, -mv.z);
        gl_PointSize = uPx / max(-mv.z, 0.5);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main() {
        float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
        gl_FragColor = vec4(vec3(1.0, 0.85, 0.6), a * vA);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const dust = new THREE.Points(dg, dustMat);
  group.add(dust);

  const state = { light: 0 };
  let ripples = true;

  return {
    name: 'Stone Hall',
    group,
    background: haze,
    fog: new THREE.FogExp2(haze.getHex(), 0.03), // columns melt into the haze with distance
    setPixelScale(px) { dustMat.uniforms.uPx.value = px * 0.5; },
    /** Shows or hides one named part (the ids in visuals/layerInfo.js). */
    setLayer(id, on) {
      if (id === 'shafts') shafts.visible = on;
      else if (id === 'columns') cols.visible = on;
      else if (id === 'dust') dust.visible = on;
      else if (id === 'ripples') ripples = on;
    },
    update(t, camPos, sources, audio, dt = 0.016) {
      const tt = reducedMotion ? 0 : t;
      state.light = damp(state.light, audio.mid * 0.6 + audio.bass * 0.4, 6, dt);
      floorMat.uniforms.uTime.value = tt;
      floorMat.uniforms.uLight.value = state.light;
      floorMat.uniforms.uCam.value.copy(camPos);
      shellMat.uniforms.uCam.value.copy(camPos);
      dustMat.uniforms.uTime.value = tt;
      shaftMat.uniforms.uOpacity.value = 0.22 + state.light * 0.5 + audio.hit * 0.1;
      const arr = floorMat.uniforms.uSrc.value;
      for (let i = 0; i < MAX_SRC; i++) {
        const s = sources[i];
        if (s && ripples) arr[i].set(s.x, s.y, s.z, s.level);
        else arr[i].set(0, 0, 0, 0);
      }
    },
    dispose() {
      group.traverse((n) => { n.geometry?.dispose?.(); n.material?.dispose?.(); });
    },
  };
}
