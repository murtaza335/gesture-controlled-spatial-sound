/**
 * World: DJ Space. A dark club around the listener (listener at the origin facing −Z, the booth in front):
 *  - speaker stacks front, sides and rear; woofers pump with the bass
 *  - wave rings leave every speaker on each bass hit and travel across the room
 *  - glowing waveform ribbons: one across the stage, two circling the listener
 *  - a spectrum wall behind the booth, a dance floor with a shockwave, sweeping lasers, haze
 * `audio` = { bass, mid, high (0..1, smoothed), hit (0..1 decaying), hitAge (s), wave (Uint8Array time domain), bands (Float32Array 0..1) }.
 * All procedural. Colours are >1 on purpose so the bloom picks them up.
 */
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
uniform float uTime; uniform float uPulse; uniform vec3 uA; uniform vec3 uB; varying vec3 vW;
void main() {
  vec3 c = vec3(0.012, 0.008, 0.026);
  vec3 col = mix(uA, uB, 0.5 + 0.5 * sin(vW.x * 0.25 + vW.z * 0.25 + uTime * 0.4));
  float strip = 0.0;
  for (int i = 0; i < 3; i++) strip += smoothstep(0.045, 0.0, abs(vW.y - (-0.3 + float(i) * 1.7)));
  c += col * strip * (0.5 + uPulse * 1.0);
  vec2 g = abs(fract(vec2(vW.x + vW.z, vW.y) * 0.7) - 0.5);
  c += col * smoothstep(0.46, 0.5, max(g.x, g.y)) * 0.03 * (1.0 + uPulse * 2.0);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;
const FLOOR_FRAG = /* glsl */ `
uniform float uTime; uniform float uPulse; uniform float uHitT; uniform vec3 uA; uniform vec3 uB; uniform vec4 uSrc[${MAX_SRC}]; varying vec3 vW;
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
  vec3 c = vec3(0.016, 0.012, 0.034);
  c += col * grout * (0.08 + uPulse * 0.35);
  c += col * flick * (0.03 + uPulse * 0.15);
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
varying float vA;
void main() {
  float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
  gl_FragColor = vec4(vec3(0.7, 0.6, 1.0), a * vA);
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
  woofers.forEach((w, i) => rimMesh.setColorAt(i, C.copy(w.rim).multiplyScalar(1.6)));

  const hornMesh = instanced(new THREE.TorusGeometry(0.13, 0.02, 8, 24), new THREE.MeshBasicMaterial({ color: 0xffffff }), Math.max(1, horns.length));
  hornMesh.count = horns.length;
  horns.forEach((h, i) => {
    hornMesh.setMatrixAt(i, M.copy(h.m).multiply(T.makeTranslation(0, h.y, h.z)));
    hornMesh.setColorAt(i, C.copy(h.rim).multiplyScalar(1.6));
  });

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
  return { meshes: [cabMesh, rimMesh, coneMesh, capMesh, hornMesh], pump };
}

export function buildDjSpace(THREE, { reducedMotion = false } = {}) {
  const group = new THREE.Group();
  const A = new THREE.Vector3(...CYAN);
  const B = new THREE.Vector3(...MAGENTA);
  const toDispose = [];

  // ----- room shell -----
  const roomMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPulse: { value: 0 }, uA: { value: A }, uB: { value: B } },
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
      uTime: { value: 0 }, uPulse: { value: 0 }, uHitT: { value: 1 }, uA: { value: A }, uB: { value: B },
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
    const rimColor = hdr(THREE, rim);
    parts.cabs.push({ m: o.matrix.clone(), w: spec.w, h: spec.h, d: spec.d });
    for (const [wy, r] of spec.woofers) parts.woofers.push({ m: o.matrix.clone(), y: wy, z: spec.d / 2 + 0.005, r, rim: rimColor, sub: !!spec.sub });
    if (spec.horn) parts.horns.push({ m: o.matrix.clone(), y: spec.h / 2 - 0.3, z: spec.d / 2 + 0.005, rim: rimColor });
    if (emits) {
      const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(o.quaternion);
      const pos = o.position.clone().addScaledVector(dir, spec.d / 2 + 0.1);
      emitters.push({ pos, dir, rim, rings: [] });
    }
  }
  for (const sx of [-1, 1]) {
    const x = sx * 5.2;
    placeSpeaker({ w: 1.9, h: 1.5, d: 1.5, woofers: [[0, 0.62]], sub: true }, x, FLOOR_Y, -12.6, [0, 4], sx < 0 ? CYAN : MAGENTA, false);
    placeSpeaker({ w: 1.4, h: 2.3, d: 1.1, woofers: [[-0.5, 0.38], [0.35, 0.28]], horn: true }, x, FLOOR_Y + 1.5, -12.4, [0, 4], sx < 0 ? CYAN : MAGENTA);
    placeSpeaker({ w: 1.1, h: 2.2, d: 0.9, woofers: [[-0.3, 0.34]], horn: true }, sx * 9.3, FLOOR_Y, -3, [0, -3], sx < 0 ? MAGENTA : CYAN);
    placeSpeaker({ w: 1.1, h: 2.2, d: 0.9, woofers: [[-0.3, 0.34]], horn: true }, sx * 6.5, FLOOR_Y, 6, [0, -2], sx < 0 ? CYAN : MAGENTA);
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

  // ----- spectrum wall behind the booth -----
  const bars = new THREE.InstancedMesh(new THREE.BoxGeometry(0.2, 1, 0.12), new THREE.MeshBasicMaterial({ color: 0xffffff }), BARS);
  const col = new THREE.Color();
  for (let i = 0; i < BARS; i++) {
    const u = i / (BARS - 1);
    col.setRGB(CYAN[0] + (MAGENTA[0] - CYAN[0]) * u, CYAN[1] + (MAGENTA[1] - CYAN[1]) * u, CYAN[2] + (MAGENTA[2] - CYAN[2]) * u).multiplyScalar(1.2);
    bars.setColorAt(i, col);
  }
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
  const COLS = [CYAN, MAGENTA, GREEN];
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false });
  const beamMesh = new THREE.InstancedMesh(beamGeo, beamMat, BEAMS);
  beamMesh.frustumCulled = false;
  const beamObj = new THREE.Object3D();
  for (let i = 0; i < BEAMS; i++) beamMesh.setColorAt(i, hdr(THREE, COLS[i % 3], 1.6));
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
  const hazeMat = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uPx: { value: 40 } }, vertexShader: HAZE_VERT, fragmentShader: HAZE_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const hazePoints = new THREE.Points(hg, hazeMat);
  group.add(hazePoints);

  const state = { pump: 0, subPump: 0, spin: 0, pulse: 0 };
  const show = { lights: true, floorfx: true, ripples: true }; // the layers that are drawn by shaders and lights, not by one mesh
  const V3 = new THREE.Vector3();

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

  return {
    name: 'DJ Space',
    group,
    background: new THREE.Color(0.008, 0.004, 0.018),
    setPixelScale(px) { hazeMat.uniforms.uPx.value = px * 0.5; },

    /** Shows or hides one named part (the ids in visuals/layerInfo.js). */
    setLayer(id, on) {
      switch (id) {
        case 'speakers': speakerKit.meshes.forEach((m) => { m.visible = on; }); break;
        case 'rings': ringMesh.visible = on; break;
        case 'stage': stageWave.mesh.visible = on; break;
        case 'around': ringWaveLow.mesh.visible = on; ringWaveHigh.mesh.visible = on; break;
        case 'wall': bars.visible = on; break;
        case 'lasers': beamMesh.visible = on; break;
        case 'haze': hazePoints.visible = on; break;
        case 'lights': case 'floorfx': case 'ripples': show[id] = on; break;
        default: break;
      }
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
      lightA.intensity = show.lights ? 4 + audio.bass * 14 : 0;
      lightB.intensity = show.lights ? 4 + audio.mid * 14 : 0;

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
          ringMesh.setColorAt(r.slot, ringColor.copy(em.rim instanceof THREE.Color ? em.rim : hdr(THREE, em.rim)).multiplyScalar(1.3 * (1 - u) * 0.5));
        }
      }
      ringMesh.instanceMatrix.needsUpdate = true;
      if (ringMesh.instanceColor) ringMesh.instanceColor.needsUpdate = true;

      updateRibbons(audio, t);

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
}
