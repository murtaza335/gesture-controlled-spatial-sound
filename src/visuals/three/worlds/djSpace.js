/**
 * World: DJ Space. A dark club around the listener (listener at the origin facing −Z, the booth in front):
 *  - speaker stacks front, sides and rear; woofers pump with the bass
 *  - wave rings leave every speaker on each bass hit and travel across the room
 *  - glowing waveform ribbons: one across the stage, two circling the listener
 *  - a spectrum wall behind the booth, a dance floor with a shockwave, sweeping lasers, haze
 * `audio` = { bass, mid, high (0..1, smoothed), hit (0..1 decaying), hitAge (s), wave (Uint8Array time domain), bands (Float32Array 0..1) }.
 * All procedural. Colours are >1 on purpose so the bloom picks them up.
 */
import { createFlashLimiter } from '../../flashLimiter.js';
import { defaults } from '../../../state/djSettings.js';
import { STYLE_DEFS, FLOOR_MODES, resolveColors, componentsOn, lightened, floorMode, hexToRgb, shiftHue } from '../../roomStyles.js';

export const FLOOR_Y = -1.1;
const CEIL_Y = 5;
const MAX_SRC = 12; // matches MAX_SOURCES in audio/clones.js
const CYAN = [0.1, 0.9, 1.0];
const MAGENTA = [1.0, 0.15, 0.7];
const GREEN = [0.3, 1.0, 0.35];
const BARS = 48;
const WAVE_N = 128;
const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));

const ROOM_VERT = /* glsl */ `
varying vec3 vW;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const ROOM_FRAG = /* glsl */ `
uniform float uTime; uniform float uPulse; uniform vec3 uA; uniform vec3 uB; uniform vec3 uBase; uniform float uStrip; uniform float uGridK; uniform float uStrobe; varying vec3 vW;
void main() {
  vec3 c = uBase;
  vec3 col = mix(uA, uB, 0.5 + 0.5 * sin(vW.x * 0.25 + vW.z * 0.25 + uTime * 0.4));
  float strip = 0.0;
  for (int i = 0; i < 3; i++) strip += smoothstep(0.045, 0.0, abs(vW.y - (-0.3 + float(i) * 1.7)));
  c += col * strip * uStrip * (0.5 + uPulse * 1.0);
  vec2 g = abs(fract(vec2(vW.x + vW.z, vW.y) * 0.7) - 0.5);
  c += col * smoothstep(0.46, 0.5, max(g.x, g.y)) * 0.03 * uGridK * (1.0 + uPulse * 2.0);
  c += vec3(uStrobe * 0.35);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;
const FLOOR_FRAG = /* glsl */ `
uniform float uTime; uniform float uPulse; uniform float uHitT; uniform vec3 uA; uniform vec3 uB; uniform vec3 uBase; uniform float uMode; uniform float uNeon; uniform vec4 uSrc[${MAX_SRC}]; varying vec3 vW;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 f = fract(vW.xz) - 0.5;
  float grout = smoothstep(0.45, 0.5, max(abs(f.x), abs(f.y)));
  float d = length(vW.xz);
  vec3 col = mix(uA, uB, 0.5 + 0.5 * sin(d * 0.45 - uTime * 0.8));
  float cell = hash(floor(vW.xz));
  float flick = step(0.86, cell) * (0.5 + 0.5 * sin(uTime * 2.0 + cell * 40.0));
  float shock = smoothstep(0.7, 0.0, abs(d - uHitT * 16.0)) * (1.0 - uHitT) * step(uHitT, 0.999);
  float ripple = 0.0;
  for (int i = 0; i < ${MAX_SRC}; i++) {
    float r = length(vW.xz - uSrc[i].xz);
    ripple += uSrc[i].w * smoothstep(0.0, 0.2, sin(r * 9.0 - uTime * 2.5) * 0.5 + 0.5 - 0.55) * exp(-r * 0.9);
  }
  float gk = uMode > 2.5 ? 0.0 : (uMode > 1.5 ? 0.35 : 1.0);
  float fk = uMode < 0.5 ? 1.0 : 0.0;
  float chk = (uMode > 1.5 && uMode < 2.5) ? mod(floor(vW.x) + floor(vW.z), 2.0) : 0.0;
  vec3 c = uBase * 1.3;
  c += col * grout * gk * uNeon * (0.08 + uPulse * 0.35);
  c += col * flick * fk * uNeon * (0.03 + uPulse * 0.15);
  c += col * chk * (0.04 + uPulse * 0.1);
  c += col * shock * 0.9;
  c += col * ripple * 0.6;
  c *= smoothstep(26.0, 6.0, d + 0.0);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;
const HAZE_VERT = /* glsl */ `
uniform float uTime; uniform float uPx; attribute vec3 aSeed; varying float vA;
void main() {
  vec3 p = vec3(aSeed.x * 9.0, aSeed.y * 3.0 + 1.9, aSeed.z * 11.0 - 4.0);
  p.x += sin(uTime * 0.07 + aSeed.y * 9.0) * 0.8;
  p.z += cos(uTime * 0.05 + aSeed.x * 9.0) * 0.8;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vA = 0.2 * smoothstep(14.0, 1.0, -mv.z);
  gl_PointSize = uPx / max(-mv.z, 0.6);
  gl_Position = projectionMatrix * mv;
}`;
const HAZE_FRAG = /* glsl */ `
varying float vA; uniform float uHaze; uniform vec3 uA;
void main() {
  float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
  gl_FragColor = vec4(mix(vec3(0.7, 0.6, 1.0), uA, 0.3), a * vA * uHaze);
  #include <colorspace_fragment>
}`;

const LED_FRAG = /* glsl */ `
uniform float uTime; uniform float uMode; uniform float uBass; uniform float uMid; uniform float uHigh;
uniform vec3 uA; uniform vec3 uB; uniform float uBands[16]; varying vec2 vUv;
void main() {
  vec2 p = vUv;
  vec3 col = mix(uA, uB, p.x);
  float v = 0.0;
  if (uMode < 0.5) {
    int k = int(clamp(floor(p.x * 16.0), 0.0, 15.0));
    float lvl = 0.0;
    for (int i = 0; i < 16; i++) if (i == k) lvl = uBands[i];
    float cell = step(fract(p.x * 16.0), 0.82) * step(fract(p.y * 12.0), 0.7);
    v = step(p.y, 0.1 + lvl * 0.85) * cell;
  } else if (uMode < 1.5) {
    float y = 0.5 + 0.18 * sin(p.x * 18.0 + uTime * 3.0) * (0.3 + uBass) + 0.1 * sin(p.x * 41.0 - uTime * 5.0) * uHigh;
    v = smoothstep(0.03, 0.0, abs(p.y - y));
  } else {
    float d = length((p - 0.5) * vec2(2.4, 1.0));
    v = 0.5 + 0.5 * sin(d * 18.0 - uTime * 3.0 - uBass * 6.0);
    v *= 0.35 + uMid * 0.8;
    col = mix(uB, uA, v);
  }
  gl_FragColor = vec4(col * v * 1.4 + vec3(0.01, 0.01, 0.02), 1.0);
  #include <colorspace_fragment>
}`;

function hdr(THREE, rgb, k = 1) {
  return new THREE.Color(rgb[0] * k, rgb[1] * k, rgb[2] * k);
}

/** A flat strip that follows a waveform. `straight`: across the stage; otherwise a closed ring around the listener. */
function makeRibbon(THREE, color, closed) {
  const n = WAVE_N;
  const pos = new Float32Array(n * 2 * 3);
  const idx = [];
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const a = i * 2;
    const b = ((i + 1) % n) * 2;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 40);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.frustumCulled = false;
  return { mesh: m, pos, attr: g.attributes.position };
}

/**
 * Instanced speaker parts. Every cabinet, rim, cone and cap is the same few shapes repeated, so each kind is ONE draw
 * call (`InstancedMesh`) instead of one per piece. `cabs`, `woofers` and `horns` come from placeSpeaker().
 * Woofers pump: their matrices are rewritten each frame by the returned `pump(pumpMetres, subMetres)`.
 */
function makeSpeakerKit(THREE, { cabs, woofers, horns }) {
  const instanced = (geo, mat, n) => {
    const m = new THREE.InstancedMesh(geo, mat, n);
    m.frustumCulled = false;
    return m;
  };
  const M = new THREE.Matrix4();
  const T = new THREE.Matrix4();
  const S = new THREE.Matrix4();
  const C = new THREE.Color();

  const cabMesh = instanced(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x0c0c14, roughness: 0.55, metalness: 0.35 }), cabs.length);
  cabs.forEach((c, i) => cabMesh.setMatrixAt(i, M.copy(c.m).multiply(S.makeScale(c.w, c.h, c.d))));

  const rimMesh = instanced(new THREE.TorusGeometry(1, 0.07, 10, 40), new THREE.MeshBasicMaterial({ color: 0xffffff }), woofers.length);
  const coneMesh = instanced(new THREE.CircleGeometry(0.95, 32), new THREE.MeshStandardMaterial({ color: 0x14141f, roughness: 0.8 }), woofers.length);
  const capGeo = new THREE.SphereGeometry(0.3, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  capGeo.rotateX(Math.PI / 2);
  const capMesh = instanced(capGeo, new THREE.MeshStandardMaterial({ color: 0x1e1e2e, roughness: 0.4, metalness: 0.5 }), woofers.length);

  const hornMesh = instanced(new THREE.TorusGeometry(0.13, 0.02, 8, 24), new THREE.MeshBasicMaterial({ color: 0xffffff }), Math.max(1, horns.length));
  hornMesh.count = horns.length;
  horns.forEach((h, i) => {
    hornMesh.setMatrixAt(i, M.copy(h.m).multiply(T.makeTranslation(0, h.y, h.z)));
  });
  /** `tint(which, k)` → colour for 'A' | 'B' (the current theme colours). */
  function recolor(tint) {
    woofers.forEach((w, i) => rimMesh.setColorAt(i, C.copy(tint(w.which, 1.6))));
    horns.forEach((h, i) => hornMesh.setColorAt(i, C.copy(tint(h.which, 1.6))));
    if (rimMesh.instanceColor) rimMesh.instanceColor.needsUpdate = true;
    if (hornMesh.instanceColor) hornMesh.instanceColor.needsUpdate = true;
  }

  /** Rewrites the woofer matrices: `pump` metres of travel for the normal ones, `sub` for the subs. */
  function pump(pumpM, subM) {
    woofers.forEach((w, i) => {
      M.copy(w.m).multiply(T.makeTranslation(0, w.y, w.z + (w.sub ? subM : pumpM)));
      S.makeScale(w.r, w.r, w.r);
      const base = M.clone().multiply(S);
      rimMesh.setMatrixAt(i, base);
      coneMesh.setMatrixAt(i, base);
      capMesh.setMatrixAt(i, base);
    });
    rimMesh.instanceMatrix.needsUpdate = true;
    coneMesh.instanceMatrix.needsUpdate = true;
    capMesh.instanceMatrix.needsUpdate = true;
  }
  pump(0, 0);
  return { meshes: [cabMesh, rimMesh, coneMesh, capMesh, hornMesh], pump, recolor };
}

export function buildDjSpace(THREE, { reducedMotion = false } = {}) {
  const group = new THREE.Group();
  const A = new THREE.Vector3(...CYAN);
  const B = new THREE.Vector3(...MAGENTA);
  const BASE = new THREE.Vector3(0.012, 0.008, 0.026);
  const toDispose = [];
  const limiter = createFlashLimiter({ maxPerSec: 3, reduced: reducedMotion });
  // the theme: current colours (rgb, possibly hue-turned), levels, which parts are present and which layers are shown
  const T = { rgb: { A: [...CYAN], B: [...MAGENTA], C: [...GREEN] }, hex: null, neon: 1, light: 1, follow: false, hueDeg: 0, comp: {}, strobeUntil: 0, crowd: 0.6, screenMode: 0 };
  const layerOn = {};
  const tc = new THREE.Color();
  const tint = (which, k = 1) => { const r = T.rgb[which]; return tc.setRGB(r[0] * k * T.neon, r[1] * k * T.neon, r[2] * k * T.neon); };

  // ----- room shell -----
  const roomMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPulse: { value: 0 }, uA: { value: A }, uB: { value: B }, uBase: { value: BASE }, uStrip: { value: 1 }, uGridK: { value: 1 }, uStrobe: { value: 0 } },
    vertexShader: ROOM_VERT,
    fragmentShader: ROOM_FRAG,
    side: THREE.BackSide,
  });
  const ROOM = { w: 20, d: 22, zc: -4 };
  const room = new THREE.Mesh(new THREE.BoxGeometry(ROOM.w, CEIL_Y - FLOOR_Y, ROOM.d), roomMat);
  room.position.set(0, (CEIL_Y + FLOOR_Y) / 2, ROOM.zc);
  group.add(room);

  const floorMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uPulse: { value: 0 }, uHitT: { value: 1 }, uA: { value: A }, uB: { value: B }, uBase: { value: BASE }, uMode: { value: 0 }, uNeon: { value: 1 },
      uSrc: { value: Array.from({ length: MAX_SRC }, () => new THREE.Vector4()) },
    },
    vertexShader: ROOM_VERT,
    fragmentShader: FLOOR_FRAG,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.w, ROOM.d), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, FLOOR_Y + 0.005, ROOM.zc);
  group.add(floor);

  // lights for the speaker cabinets and the booth
  const lightA = new THREE.PointLight(0x19e6ff, 6, 16);
  lightA.position.set(-4, 3.5, -6);
  const lightB = new THREE.PointLight(0xff2ab0, 6, 16);
  lightB.position.set(4, 3.5, -6);
  group.add(lightA, lightB);

  // ----- stage + booth -----
  const stageTop = FLOOR_Y + 0.5;
  const stage = new THREE.Mesh(new THREE.BoxGeometry(6, 0.5, 3), new THREE.MeshStandardMaterial({ color: 0x0b0b12, roughness: 0.5, metalness: 0.4 }));
  stage.position.set(0, FLOOR_Y + 0.25, -12);
  const edge = new THREE.Mesh(new THREE.BoxGeometry(6.02, 0.04, 0.04), new THREE.MeshBasicMaterial({ color: hdr(THREE, CYAN, 2) }));
  edge.position.set(0, stageTop, -10.5);
  const table = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.9, 1.0), new THREE.MeshStandardMaterial({ color: 0x10101a, roughness: 0.4, metalness: 0.5 }));
  table.position.set(0, stageTop + 0.45, -11.6);
  const mixer = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.04, 0.8), new THREE.MeshBasicMaterial({ color: hdr(THREE, MAGENTA, 1.4) }));
  mixer.position.set(0, stageTop + 0.92, -11.6);
  group.add(stage, edge, table, mixer);
  const platters = [];
  const platTint = []; // [material, which, k] for everything that takes a theme colour
  platTint.push([edge.material, 'A', 2], [mixer.material, 'B', 1.4]);
  for (const sx of [-1, 1]) {
    const p = new THREE.Group();
    p.position.set(sx * 1.35, stageTop + 0.93, -11.6);
    p.add(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.05, 36), new THREE.MeshStandardMaterial({ color: 0x050508, roughness: 0.3, metalness: 0.6 })));
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.015, 8, 40), new THREE.MeshBasicMaterial({ color: hdr(THREE, sx < 0 ? CYAN : MAGENTA, 2) }));
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.03;
    const mark = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.01, 0.34), new THREE.MeshBasicMaterial({ color: hdr(THREE, GREEN, 2) }));
    mark.position.set(0, 0.03, -0.18);
    p.add(rim, mark);
    platTint.push([rim.material, sx < 0 ? 'A' : 'B', 2], [mark.material, 'C', 2]);
    group.add(p);
    platters.push(p);
  }

  // ----- speakers -----
  const emitters = []; // { pos, dir, rings }
  const parts = { cabs: [], woofers: [], horns: [] }; // collected here, drawn as a few instanced batches below
  function placeSpeaker(spec, x, y, z, target, rim, emits = true) {
    const o = new THREE.Object3D();
    o.position.set(x, y + spec.h / 2, z);
    o.lookAt(target[0], y + spec.h / 2, target[1]);
    o.updateMatrix();
    const rimColor = rim;
    parts.cabs.push({ m: o.matrix.clone(), w: spec.w, h: spec.h, d: spec.d });
    for (const [wy, r] of spec.woofers) parts.woofers.push({ m: o.matrix.clone(), y: wy, z: spec.d / 2 + 0.005, r, which: rimColor, sub: !!spec.sub });
    if (spec.horn) parts.horns.push({ m: o.matrix.clone(), y: spec.h / 2 - 0.3, z: spec.d / 2 + 0.005, which: rimColor });
    if (emits) {
      const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(o.quaternion);
      const pos = o.position.clone().addScaledVector(dir, spec.d / 2 + 0.1);
      emitters.push({ pos, dir, which: rim, rings: [] });
    }
  }
  for (const sx of [-1, 1]) {
    const x = sx * 5.2;
    placeSpeaker({ w: 1.9, h: 1.5, d: 1.5, woofers: [[0, 0.62]], sub: true }, x, FLOOR_Y, -12.6, [0, 4], sx < 0 ? 'A' : 'B', false);
    placeSpeaker({ w: 1.4, h: 2.3, d: 1.1, woofers: [[-0.5, 0.38], [0.35, 0.28]], horn: true }, x, FLOOR_Y + 1.5, -12.4, [0, 4], sx < 0 ? 'A' : 'B');
    placeSpeaker({ w: 1.1, h: 2.2, d: 0.9, woofers: [[-0.3, 0.34]], horn: true }, sx * 9.3, FLOOR_Y, -3, [0, -3], sx < 0 ? 'B' : 'A');
    placeSpeaker({ w: 1.1, h: 2.2, d: 0.9, woofers: [[-0.3, 0.34]], horn: true }, sx * 6.5, FLOOR_Y, 6, [0, -2], sx < 0 ? 'A' : 'B');
  }

  const speakerKit = makeSpeakerKit(THREE, parts);
  group.add(...speakerKit.meshes);

  // wave rings: a pool of 4 per emitter, facing along the speaker axis. ONE instanced mesh for all of them: each
  // ring's fade is its instance colour (the blending is additive, so colour × fade looks the same as opacity).
  const RINGS_PER = 4;
  const ringMesh = new THREE.InstancedMesh(
    new THREE.RingGeometry(0.93, 1.0, 64),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
    emitters.length * RINGS_PER,
  );
  ringMesh.frustumCulled = false;
  const ringObj = new THREE.Object3D(); // scratch, for building instance matrices
  const ringColor = new THREE.Color();
  const ringQuat = new THREE.Quaternion();
  let ringSlot = 0;
  for (const em of emitters) {
    ringQuat.setFromUnitVectors(new THREE.Vector3(0, 0, 1), em.dir);
    for (let i = 0; i < RINGS_PER; i++) {
      em.rings.push({ slot: ringSlot, age: 9, quat: ringQuat.clone() });
      ringObj.position.set(0, 0, 0);
      ringObj.scale.setScalar(0);
      ringObj.updateMatrix();
      ringMesh.setMatrixAt(ringSlot, ringObj.matrix); // hidden until used
      ringMesh.setColorAt(ringSlot, ringColor.setRGB(0, 0, 0));
      ringSlot++;
    }
    em.next = 0;
    em.cool = 0;
  }
  group.add(ringMesh);

  // ----- waveform ribbons -----
  const stageWave = makeRibbon(THREE, hdr(THREE, CYAN, 1.3), false);
  const ringWaveLow = makeRibbon(THREE, hdr(THREE, MAGENTA, 1.2), true);
  const ringWaveHigh = makeRibbon(THREE, hdr(THREE, CYAN, 1.1), true);
  group.add(stageWave.mesh, ringWaveLow.mesh, ringWaveHigh.mesh);
  platTint.push([stageWave.mesh.material, 'A', 1.3], [ringWaveLow.mesh.material, 'B', 1.2], [ringWaveHigh.mesh.material, 'A', 1.1]);

  // ----- spectrum wall behind the booth -----
  const bars = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 1, 0.12), new THREE.MeshBasicMaterial({ color: 0xffffff }), BARS);
  const col = new THREE.Color();
  bars.frustumCulled = false;
  group.add(bars);
  const dummy = new THREE.Object3D();
  const barV = new Float32Array(BARS);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(18, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.02, 0.012, 0.045) }));
  screen.position.set(0, 1.9, -14.9);
  group.add(screen);

  // ----- lasers from the ceiling truss -----
  // the 8 beams are one instanced mesh; they share one opacity, and each has its own colour and aim
  const BEAMS = 8;
  const beamGeo = new THREE.CylinderGeometry(0.014, 0.014, 20, 6, 1, true);
  beamGeo.translate(0, -10, 0);
  const COLS = ['A', 'B', 'C'];
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false });
  const beamMesh = new THREE.InstancedMesh(beamGeo, beamMat, BEAMS);
  beamMesh.frustumCulled = false;
  const beamObj = new THREE.Object3D();
  group.add(beamMesh);
  const truss = new THREE.Mesh(new THREE.BoxGeometry(18, 0.12, 0.12), new THREE.MeshStandardMaterial({ color: 0x15151f, metalness: 0.6, roughness: 0.4 }));
  truss.position.set(0, CEIL_Y - 0.1, -8);
  group.add(truss);

  // ----- haze -----
  const NH = 260;
  const hs = new Float32Array(NH * 3);
  for (let i = 0; i < hs.length; i++) hs[i] = Math.random() * 2 - 1;
  const hg = new THREE.BufferGeometry();
  hg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NH * 3), 3));
  hg.setAttribute('aSeed', new THREE.BufferAttribute(hs, 3));
  hg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 100);
  const hazeMat = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uPx: { value: 40 }, uHaze: { value: 1 }, uA: { value: A } }, vertexShader: HAZE_VERT, fragmentShader: HAZE_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const hazePoints = new THREE.Points(hg, hazeMat);
  group.add(hazePoints);


  // ----- the crowd: simple figures that bob with the bass (as many as the Crowd slider allows) -----
  const CROWD_N = 90;
  const crowdBody = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.17, 0.75, 4, 8), new THREE.MeshStandardMaterial({ color: 0x15151d, roughness: 0.8 }), CROWD_N);
  const crowdHead = new THREE.InstancedMesh(new THREE.SphereGeometry(0.12, 10, 8), new THREE.MeshStandardMaterial({ color: 0x23202a, roughness: 0.7 }), CROWD_N);
  crowdBody.frustumCulled = false;
  crowdHead.frustumCulled = false;
  const crowdSpots = [];
  for (let i = 0; i < CROWD_N; i++) {
    // a loose half-ring of dancers between you and the booth, and a few along the sides; none inside the listener's space
    const ring = i % 3;
    const ang = (((i * 0.61803) % 1) - 0.5) * Math.PI * 1.15;
    const r = 4.6 + ring * 1.7 + ((i * 7) % 5) * 0.15;
    crowdSpots.push({ x: Math.sin(ang) * r * 1.35, z: -Math.cos(ang) * r - 0.5, ph: (i * 2.399) % 6.283, k: 0.6 + ((i * 13) % 7) / 10 });
  }
  group.add(crowdBody, crowdHead);

  // ----- disco ball: faceted mirror ball with light dots turning over the walls -----
  const ball = new THREE.Group();
  ball.position.set(0, CEIL_Y - 1.6, -6.5);
  const ballMat = new THREE.MeshStandardMaterial({ color: 0xcfd6e6, metalness: 1, roughness: 0.12, flatShading: true, emissive: 0x222233, emissiveIntensity: 0.6 });
  ball.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.65, 2), ballMat));
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.6, 6), new THREE.MeshBasicMaterial({ color: 0x555566 }));
  rod.position.y = 1.1;
  ball.add(rod);
  const DOTS = 70;
  const dotPos = new Float32Array(DOTS * 3);
  for (let i = 0; i < DOTS; i++) {
    const u = Math.random() * 2 - 1;
    const a = Math.random() * Math.PI * 2;
    const rr = 8.5 + Math.random() * 1.5;
    dotPos.set([Math.sqrt(1 - u * u) * Math.cos(a) * rr, u * rr * 0.6, Math.sqrt(1 - u * u) * Math.sin(a) * rr], i * 3);
  }
  const dotGeo = new THREE.BufferGeometry();
  dotGeo.setAttribute('position', new THREE.BufferAttribute(dotPos, 3));
  const dotMat = new THREE.PointsMaterial({ size: 0.34, color: new THREE.Color(1.4, 1.4, 1.6), transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false });
  const dots = new THREE.Points(dotGeo, dotMat);
  dots.frustumCulled = false;
  ball.add(dots);
  group.add(ball);

  // ----- moving heads: four spotlights that sweep and follow the mid -----
  const HEADS = 4;
  const headGeo = new THREE.ConeGeometry(0.7, 11, 18, 1, true);
  headGeo.translate(0, -5.5, 0);
  const headMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const headMesh = new THREE.InstancedMesh(headGeo, headMat, HEADS);
  headMesh.frustumCulled = false;
  group.add(headMesh);

  // ----- LED screen behind the booth -----
  const ledMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uMode: { value: 0 }, uBass: { value: 0 }, uMid: { value: 0 }, uHigh: { value: 0 }, uA: { value: A }, uB: { value: B }, uBands: { value: new Array(16).fill(0) } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: LED_FRAG,
  });
  const led = new THREE.Mesh(new THREE.PlaneGeometry(11, 4), ledMat);
  led.position.set(0, 2.1, -14.45);
  group.add(led);
  const strobeLight = new THREE.PointLight(0xffffff, 0, 30);
  strobeLight.position.set(0, 3, -6);
  group.add(strobeLight);

  const state = { pump: 0, subPump: 0, spin: 0, pulse: 0 };
  const show = { lights: true, floorfx: true, ripples: true }; // the layers that are drawn by shaders and lights, not by one mesh
  const V3 = new THREE.Vector3();


  const vis = (id) => !!T.comp[id] && layerOn[id] !== false;
  function applyVis() {
    speakerKit.meshes.forEach((m) => { m.visible = vis('speakers'); });
    ringMesh.visible = vis('rings');
    stageWave.mesh.visible = vis('stage');
    ringWaveLow.mesh.visible = ringWaveHigh.mesh.visible = vis('around');
    bars.visible = vis('wall');
    beamMesh.visible = vis('lasers');
    hazePoints.visible = vis('haze');
    crowdBody.visible = crowdHead.visible = vis('crowd');
    ball.visible = vis('discoball');
    headMesh.visible = vis('heads');
    led.visible = vis('screen');
  }

  /** Writes the current theme colours into everything that carries one. */
  function recolor() {
    A.set(...T.rgb.A);
    B.set(...T.rgb.B);
    for (const [mat, which, k] of platTint) mat.color.copy(tint(which, k));
    speakerKit.recolor(tint);
    const wA = T.rgb.A;
    const wB = T.rgb.B;
    for (let i = 0; i < BARS; i++) {
      const u = i / (BARS - 1);
      col.setRGB(wA[0] + (wB[0] - wA[0]) * u, wA[1] + (wB[1] - wA[1]) * u, wA[2] + (wB[2] - wA[2]) * u).multiplyScalar(1.2 * T.neon);
      bars.setColorAt(i, col);
    }
    if (bars.instanceColor) bars.instanceColor.needsUpdate = true;
    for (let i = 0; i < BEAMS; i++) beamMesh.setColorAt(i, tint(COLS[i % 3], 1.6));
    if (beamMesh.instanceColor) beamMesh.instanceColor.needsUpdate = true;
    for (let i = 0; i < HEADS; i++) headMesh.setColorAt(i, tint(i % 2 ? 'B' : 'A', 1.5));
    if (headMesh.instanceColor) headMesh.instanceColor.needsUpdate = true;
    lightA.color.copy(tint('A', 1));
    lightB.color.copy(tint('B', 1));
  }

  function setHue(deg) {
    T.hueDeg = deg;
    const h = T.hex;
    if (!h) return;
    T.rgb.A = hexToRgb(deg ? shiftHue(h.a, deg) : h.a);
    T.rgb.B = hexToRgb(deg ? shiftHue(h.b, deg) : h.b);
    T.rgb.C = hexToRgb(deg ? shiftHue(h.accent, deg) : h.accent);
    recolor();
  }

  function updateRibbons(audio, t) {
    const wave = audio.wave;
    const step = wave ? Math.floor(wave.length / WAVE_N) : 0;
    const s = (i) => (wave ? (wave[Math.min(wave.length - 1, i * step)] - 128) / 128 : 0);
    const amp = 1.6 + audio.bass * 1.2;
    // across the stage
    const P = stageWave.pos;
    for (let i = 0; i < WAVE_N; i++) {
      const u = i / (WAVE_N - 1);
      const x = -8 + u * 16;
      const env = Math.sin(u * Math.PI); // taper to the ends
      const y = 1.5 + s(i) * amp * env;
      P.set([x, y - 0.04, -9.2, x, y + 0.04, -9.2], i * 6);
    }
    stageWave.attr.needsUpdate = true;
    // rings around the listener (the seam is blended so the loop is closed)
    for (const [rb, y0, r0, flip] of [[ringWaveLow, -0.6, 3.1, 1], [ringWaveHigh, 1.6, 3.6, -1]]) {
      const Q = rb.pos;
      for (let i = 0; i < WAVE_N; i++) {
        const a = (i / WAVE_N) * Math.PI * 2;
        let v = s(i);
        const blend = i > WAVE_N - 10 ? (i - (WAVE_N - 10)) / 10 : 0;
        v = v * (1 - blend) + s(0) * blend;
        const r = r0 + v * flip * 0.9 * (0.6 + audio.bass);
        const x = Math.sin(a) * r;
        const z = -Math.cos(a) * r;
        const hh = 0.025 + audio.high * 0.02;
        Q.set([x, y0 - hh, z, x, y0 + hh, z], i * 6);
      }
      rb.attr.needsUpdate = true;
    }
  }

  const api = {
    name: 'DJ Space',
    group,
    background: new THREE.Color(0.008, 0.004, 0.018),
    setPixelScale(px) { hazeMat.uniforms.uPx.value = px * 0.5; },

    /** Shows or hides one named part (the ids in visuals/layerInfo.js). */
    setLayer(id, on) {
      if (id === 'lights' || id === 'floorfx' || id === 'ripples') { show[id] = on; return; }
      layerOn[id] = on;
      applyVis();
    },

    /**
     * The room's look (the `room` part of the DJ settings): style, colours, levels, floor and which parts are present.
     * `keep` (optional) keeps only that many of the heaviest parts, for the frame-rate governor.
     */
    setTheme(r, keep = 99) {
      const sd = STYLE_DEFS[r.style] ?? STYLE_DEFS.neon;
      T.hex = resolveColors(r);
      T.neon = r.neonLevel;
      T.light = sd.light * r.lightLevel;
      T.follow = !!r.followMusic;
      T.comp = lightened(componentsOn(r), keep);
      T.crowd = r.crowd;
      T.screenMode = ['spectrum', 'wave', 'pattern'].indexOf(r.screenMode);
      BASE.set(...sd.base);
      roomMat.uniforms.uStrip.value = sd.strip * r.neonLevel;
      roomMat.uniforms.uGridK.value = sd.grid;
      floorMat.uniforms.uMode.value = Math.max(0, FLOOR_MODES.indexOf(floorMode(r)));
      floorMat.uniforms.uNeon.value = r.neonLevel;
      hazeMat.uniforms.uHaze.value = r.haze;
      crowdBody.count = crowdHead.count = Math.round(CROWD_N * r.crowd);
      if (!T.follow) T.hueDeg = 0;
      setHue(T.hueDeg);
      applyVis();
    },

    /**
     * @param {number} t seconds
     * @param {{x:number,y:number,z:number,level:number}[]} sources
     */
    update(t, camPos, sources, audio, dt = 0.016) {
      const tt = reducedMotion ? 0 : t;
      state.pump = damp(state.pump, audio.bass, 25, dt);
      state.subPump = damp(state.subPump, audio.bass, 18, dt);
      state.pulse = damp(state.pulse, audio.bass * 0.7 + audio.mid * 0.3, 10, dt);
      roomMat.uniforms.uTime.value = tt;
      roomMat.uniforms.uPulse.value = state.pulse;
      floorMat.uniforms.uTime.value = tt;
      floorMat.uniforms.uPulse.value = state.pulse;
      floorMat.uniforms.uHitT.value = show.floorfx ? Math.min(1, audio.hitAge / 1.4) : 1;
      hazeMat.uniforms.uTime.value = tt;
      const arr = floorMat.uniforms.uSrc.value;
      for (let i = 0; i < MAX_SRC; i++) {
        const s = sources[i];
        if (s && show.ripples) arr[i].set(s.x, s.y, s.z, s.level);
        else arr[i].set(0, 0, 0, 0);
      }
      lightA.intensity = show.lights ? (4 + audio.bass * 14) * T.light : 0;
      lightB.intensity = show.lights ? (4 + audio.mid * 14) * T.light : 0;

      // colour follows the music: a slow turn round the colour wheel, pushed along by the mid
      if (T.follow && !reducedMotion) {
        T.drift = (T.drift ?? 0) + dt * (6 + audio.mid * 30);
        const d = Math.round(T.drift) % 360;
        if (d !== Math.round(T.hueDeg)) setHue(d);
      }

      // strobe (only if the style or the user has it on): a white burst on a strong hit, as often as the flash guard allows
      const strobeOn = vis('strobe');
      if (strobeOn && audio.hit > 0.95 && t > T.strobeUntil && limiter.accept(t)) T.strobeUntil = t + 0.12;
      const flashing = strobeOn && t < T.strobeUntil;
      roomMat.uniforms.uStrobe.value = flashing ? 1 : 0;
      strobeLight.intensity = flashing ? 40 : 0;

      // woofers pump
      speakerKit.pump(state.pump * 0.07, state.subPump * 0.12);

      // decks spin
      state.spin += dt * (reducedMotion ? 0.3 : 1.2 + audio.mid * 2);
      for (const p of platters) p.rotation.y = state.spin;

      // wave rings leave every speaker on a bass hit (and gently with level in between)
      for (const em of emitters) {
        em.cool -= dt;
        if (em.cool <= 0 && (audio.hit > 0.9 || (audio.bass > 0.55 && Math.random() < dt * 2))) {
          em.cool = 0.28;
          const r = em.rings[em.next++ % em.rings.length];
          r.age = 0;
        }
        for (const r of em.rings) {
          if (r.age >= 9) continue; // idle (already hidden)
          r.age += dt;
          const u = r.age / 1.6;
          if (u >= 1) {
            r.age = 9;
            ringObj.scale.setScalar(0); // hide it
            ringObj.updateMatrix();
            ringMesh.setMatrixAt(r.slot, ringObj.matrix);
            ringMesh.setColorAt(r.slot, ringColor.setRGB(0, 0, 0));
            continue;
          }
          ringObj.position.copy(em.pos).addScaledVector(em.dir, u * 9);
          ringObj.quaternion.copy(r.quat);
          ringObj.scale.setScalar(0.4 + u * 1.9);
          ringObj.updateMatrix();
          ringMesh.setMatrixAt(r.slot, ringObj.matrix);
          ringMesh.setColorAt(r.slot, ringColor.copy(tint(em.which, 1)).multiplyScalar(1.3 * (1 - u) * 0.5));
        }
      }
      ringMesh.instanceMatrix.needsUpdate = true;
      if (ringMesh.instanceColor) ringMesh.instanceColor.needsUpdate = true;

      updateRibbons(audio, t);

      // crowd bobs with the bass
      if (crowdBody.visible) {
        const n = crowdBody.count;
        for (let i = 0; i < n; i++) {
          const c = crowdSpots[i];
          const bob = reducedMotion ? 0 : Math.max(0, Math.sin(tt * 4 + c.ph)) * (0.03 + audio.bass * 0.16) * c.k;
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.position.set(c.x, FLOOR_Y + 0.55 + bob, c.z);
          dummy.updateMatrix();
          crowdBody.setMatrixAt(i, dummy.matrix);
          dummy.position.set(c.x, FLOOR_Y + 1.18 + bob, c.z);
          dummy.updateMatrix();
          crowdHead.setMatrixAt(i, dummy.matrix);
        }
        crowdBody.instanceMatrix.needsUpdate = true;
        crowdHead.instanceMatrix.needsUpdate = true;
      }

      // disco ball turns, its dots slide over the walls
      if (ball.visible) {
        ball.children[0].rotation.y = tt * 0.5;
        dots.rotation.y = tt * 0.25;
        ballMat.emissiveIntensity = 0.4 + audio.high * 1.2;
        dotMat.opacity = 0.35 + audio.mid * 0.5;
      }

      // moving heads sweep, brighter with the mid
      if (headMesh.visible) {
        for (let i = 0; i < HEADS; i++) {
          beamObj.position.set(-5.4 + i * 3.6, CEIL_Y - 0.2, -8);
          beamObj.rotation.set(0.5 + Math.sin(tt * (0.6 + i * 0.13) + i * 1.7) * 0.5, 0, Math.sin(tt * (0.45 + i * 0.09) + i) * 0.6);
          beamObj.updateMatrix();
          headMesh.setMatrixAt(i, beamObj.matrix);
        }
        headMesh.instanceMatrix.needsUpdate = true;
        headMat.opacity = 0.07 + audio.mid * 0.2;
      }

      // LED screen
      if (led.visible) {
        const u = ledMat.uniforms;
        u.uTime.value = tt;
        u.uMode.value = Math.max(0, T.screenMode);
        u.uBass.value = audio.bass;
        u.uMid.value = audio.mid;
        u.uHigh.value = audio.high;
        for (let i = 0; i < 16; i++) {
          let m = 0;
          for (let k = 0; k < 4; k++) m += audio.bands ? audio.bands[i * 4 + k] : 0;
          u.uBands.value[i] = m / 4;
        }
      }

      // spectrum wall
      for (let i = 0; i < BARS; i++) {
        const b = audio.bands ? audio.bands[Math.floor((i / BARS) * 64)] : 0;
        barV[i] = b > barV[i] ? b : damp(barV[i], b, 9, dt);
        const h = 0.15 + barV[i] * 5.2;
        dummy.position.set(-8.4 + (i / (BARS - 1)) * 16.8, FLOOR_Y + h / 2, -14.7);
        dummy.scale.set(1, h, 1);
        dummy.updateMatrix();
        bars.setMatrixAt(i, dummy.matrix);
      }
      bars.instanceMatrix.needsUpdate = true;

      // lasers sweep with the music
      const k = reducedMotion ? 0 : t;
      for (let i = 0; i < BEAMS; i++) {
        beamObj.position.set(-6 + i * 1.7, CEIL_Y - 0.15, -9 + (i % 2) * 2);
        beamObj.rotation.set(0.55 + Math.sin(k * (0.5 + i * 0.07) + i) * 0.45, 0, Math.cos(k * (0.4 + i * 0.05) + i * 2) * 0.7);
        beamObj.updateMatrix();
        beamMesh.setMatrixAt(i, beamObj.matrix);
      }
      beamMesh.instanceMatrix.needsUpdate = true;
      beamMat.opacity = 0.1 + audio.high * 0.35 + audio.hit * 0.15;
    },

    dispose() {
      group.traverse((n) => { n.geometry?.dispose?.(); n.material?.dispose?.(); });
      toDispose.length = 0;
    },
  };
  api.setTheme(defaults().room);
  return api;
}
