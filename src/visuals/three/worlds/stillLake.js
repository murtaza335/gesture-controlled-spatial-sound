/**
 * World: Still Lake (first slice). A world is { name, build(THREE, quality), update(...), room }.
 * Everything is procedural: a gradient sky dome with stars, a dark lake floor that fades into the horizon with
 * ripples that start beneath each sound, and drifting dust for depth when leaning.
 * Also in the sky: two ranges of hills, a moon behind the start position and aurora curtains ahead.
 */
export const FLOOR_Y = -1.1;
const MAX_SRC = 12; // matches MAX_SOURCES in audio/clones.js
const HORIZON = [0.07, 0.09, 0.16];
const ZENITH = [0.015, 0.02, 0.06];

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
// Sky: gradient, a moon behind the start position (+Z), aurora curtains ahead (-Z) and two ranges of hills.
// uMoon and uAurora (0..1) let the story bring them in; they default to fully on.
const SKY_FRAG = /* glsl */ `
uniform vec3 uHorizon; uniform vec3 uZenith; uniform float uTime; uniform vec3 uMoonDir; uniform float uMoon; uniform float uAurora;
varying vec3 vDir;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
// smooth 1D noise on the azimuth, for hill outlines and aurora folds
float n1(float x) { float i = floor(x); float f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hash(vec2(i, 3.0)), hash(vec2(i + 1.0, 3.0)), f); }
// 2D value noise, sampled on a circle round the listener so the hills meet themselves behind you (no seam)
float n2(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  vec3 d = normalize(vDir);
  float h = clamp(d.y, 0.0, 1.0);
  vec3 c = mix(uHorizon, uZenith, pow(h, 0.55));

  float az = atan(d.x, -d.z); // 0 straight ahead, ±π behind

  // aurora: green-to-violet curtains above the horizon in front, folding slowly
  float front = smoothstep(-0.2, 0.7, cos(az));
  float fold = n1(az * 3.0 + uTime * 0.05) * 0.6 + n1(az * 7.0 - uTime * 0.08) * 0.4;
  float band = smoothstep(0.10 + fold * 0.10, 0.28 + fold * 0.12, d.y) * smoothstep(0.75, 0.38 + fold * 0.1, d.y);
  float ray = 0.55 + 0.45 * n1(az * 38.0 + uTime * 0.1);
  vec3 aur = mix(vec3(0.10, 0.85, 0.45), vec3(0.45, 0.25, 0.9), smoothstep(0.25, 0.65, d.y));
  c += aur * band * ray * front * 0.32 * uAurora;

  // moon: a disc with a soft halo, behind the start position
  float md = dot(d, normalize(uMoonDir));
  float disc = smoothstep(0.9988, 0.9993, md);
  float halo = pow(max(md, 0.0), 220.0) * 0.55 + pow(max(md, 0.0), 24.0) * 0.08;
  c += vec3(0.85, 0.9, 1.0) * (disc * 1.6 + halo) * uMoon;

  // hills: two ranges, the far one hazier, both darker than the sky behind them
  vec2 ring = vec2(cos(az), sin(az));
  float far = 0.020 + 0.045 * n2(ring * 1.6 + 4.0) + 0.020 * n2(ring * 4.0 + 17.0);
  float near = 0.004 + 0.032 * n2(ring * 2.2 + 9.0) + 0.012 * n2(ring * 6.0 + 31.0);
  if (d.y < far) c = mix(c, uHorizon * 0.55, smoothstep(far, far - 0.006, d.y));
  if (d.y < near) c = mix(c, vec3(0.006, 0.009, 0.02), smoothstep(near, near - 0.004, d.y));

  c += (hash(gl_FragCoord.xy) - 0.5) / 255.0 * 2.0; // dither: no banding in the gradient
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;
const FLOOR_VERT = /* glsl */ `
varying vec3 vW;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const FLOOR_FRAG = /* glsl */ `
uniform vec3 uHorizon; uniform float uTime; uniform vec4 uSrc[${MAX_SRC}]; uniform vec3 uCam;
varying vec3 vW;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  float d = length(vW.xz - uCam.xz);
  vec3 base = vec3(0.012, 0.018, 0.04);
  float ripple = 0.0;
  for (int i = 0; i < ${MAX_SRC}; i++) {
    float r = length(vW.xz - uSrc[i].xz);
    float amp = uSrc[i].w;
    ripple += amp * smoothstep(0.0, 0.2, sin(r * 9.0 - uTime * 2.5) * 0.5 + 0.5 - 0.55) * exp(-r * 0.9);
  }
  vec3 c = base + vec3(0.10, 0.16, 0.30) * ripple * 0.6;
  // faint sky reflection brightens towards the horizon
  float fade = smoothstep(4.0, 38.0, d);
  c = mix(c, uHorizon, fade);
  c += (hash(gl_FragCoord.xy) - 0.5) / 255.0 * 2.0;
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;
const DUST_VERT = /* glsl */ `
uniform float uTime; uniform float uPx; attribute vec3 aSeed; varying float vA;
void main() {
  vec3 p = aSeed * vec3(12.0, 4.0, 12.0);
  p.x += sin(uTime * 0.05 + aSeed.y * 6.0) * 0.4;
  p.y = mod(p.y + uTime * 0.03 * (0.3 + aSeed.z * 0.0 + abs(aSeed.x)), 4.0) - 1.5;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vA = 0.25 * smoothstep(8.0, 1.0, -mv.z);
  gl_PointSize = uPx / max(-mv.z, 0.5);
  gl_Position = projectionMatrix * mv;
}`;
const DUST_FRAG = /* glsl */ `
varying float vA;
void main() {
  float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
  gl_FragColor = vec4(vec3(0.6, 0.7, 1.0), a * vA);
  #include <colorspace_fragment>
}`;

export function buildStillLake(THREE, { reducedMotion = false } = {}) {
  const group = new THREE.Group();
  const horizon = new THREE.Vector3(...HORIZON);

  const skyMat = new THREE.ShaderMaterial({
    uniforms: {
      uHorizon: { value: horizon },
      uZenith: { value: new THREE.Vector3(...ZENITH) },
      uTime: { value: 0 },
      uMoonDir: { value: new THREE.Vector3(0.3, 0.42, 0.86) }, // behind (+Z) and above the start position
      uMoon: { value: 1 },
      uAurora: { value: 1 },
    },
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(80, 32, 16), skyMat);
  sky.renderOrder = -10;

  // stars: only in the upper sky
  const NS = 700;
  const sp = new Float32Array(NS * 3);
  for (let i = 0; i < NS; i++) {
    const a = Math.random() * Math.PI * 2;
    const y = 0.05 + Math.random() * 0.95;
    const r = Math.sqrt(1 - y * y);
    sp.set([Math.cos(a) * r * 70, y * 70, Math.sin(a) * r * 70], i * 3);
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xcfd8ff, size: 1.4, sizeAttenuation: false, transparent: true, opacity: 0.8, depthWrite: false, fog: false }));
  stars.renderOrder = -9;

  const floorMat = new THREE.ShaderMaterial({
    uniforms: { uHorizon: { value: horizon }, uTime: { value: 0 }, uSrc: { value: Array.from({ length: MAX_SRC }, () => new THREE.Vector4(0, 0, 0, 0)) }, uCam: { value: new THREE.Vector3() } },
    vertexShader: FLOOR_VERT,
    fragmentShader: FLOOR_FRAG,
  });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(75, 48), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = FLOOR_Y;

  const ND = 220;
  const ds = new Float32Array(ND * 3);
  for (let i = 0; i < ND * 3; i++) ds[i] = Math.random() * 2 - 1;
  const dg = new THREE.BufferGeometry();
  dg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ND * 3), 3));
  dg.setAttribute('aSeed', new THREE.BufferAttribute(ds, 3));
  dg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 100);
  const dustMat = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uPx: { value: 30 } }, vertexShader: DUST_VERT, fragmentShader: DUST_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const dust = new THREE.Points(dg, dustMat);

  group.add(sky, stars, floor, dust);
  let ripples = true;

  return {
    name: 'Still Lake',
    group,
    background: new THREE.Color(...HORIZON),
    setPixelScale(px) { dustMat.uniforms.uPx.value = px; },
    /** Shows or hides one named part (the ids in visuals/layerInfo.js). */
    setLayer(id, on) {
      if (id === 'dust') dust.visible = on;
      else if (id === 'ripples') ripples = on;
    },
    /** The story brings the moon and the aurora in: each 0..1 (both default to 1). */
    setReveal({ moon = 1, aurora = 1 } = {}) {
      skyMat.uniforms.uMoon.value = moon;
      skyMat.uniforms.uAurora.value = aurora;
    },
    /** Where the moon is, as a direction from the listener (room coordinates, -Z ahead), for the story's "face the moon" check. */
    moonDir: skyMat.uniforms.uMoonDir.value.clone().normalize(),
    /** @param {{x:number,y:number,z:number,level:number}[]} sources positions in scene units, level 0..1 */
    update(t, camPos, sources) {
      const tt = reducedMotion ? 0 : t;
      floorMat.uniforms.uTime.value = tt;
      dustMat.uniforms.uTime.value = tt;
      skyMat.uniforms.uTime.value = tt;
      floorMat.uniforms.uCam.value.copy(camPos);
      sky.position.copy(camPos);
      stars.position.copy(camPos);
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
