/**
 * World: Still Lake (first slice). A world is { name, build(THREE, quality), update(...), room }.
 * Everything is procedural: a gradient sky dome with stars, a dark lake floor that fades into the horizon with
 * ripples that start beneath each sound, and drifting dust for depth when leaning.
 * Not done yet (IMMERSIVE_PLAN V3): aurora, distant hills, world picker, cross-fade, the other two worlds.
 */
export const FLOOR_Y = -1.1;
const MAX_SRC = 12; // matches MAX_SOURCES in audio/clones.js
const HORIZON = [0.07, 0.09, 0.16];
const ZENITH = [0.015, 0.02, 0.06];

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SKY_FRAG = /* glsl */ `
uniform vec3 uHorizon; uniform vec3 uZenith; varying vec3 vDir;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  float h = clamp(vDir.y, 0.0, 1.0);
  vec3 c = mix(uHorizon, uZenith, pow(h, 0.55));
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

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(80, 32, 16),
    new THREE.ShaderMaterial({ uniforms: { uHorizon: { value: horizon }, uZenith: { value: new THREE.Vector3(...ZENITH) } }, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false }),
  );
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

  return {
    name: 'Still Lake',
    group,
    background: new THREE.Color(...HORIZON),
    setPixelScale(px) { dustMat.uniforms.uPx.value = px; },
    /** @param {{x:number,y:number,z:number,level:number}[]} sources positions in scene units, level 0..1 */
    update(t, camPos, sources) {
      const tt = reducedMotion ? 0 : t;
      floorMat.uniforms.uTime.value = tt;
      dustMat.uniforms.uTime.value = tt;
      floorMat.uniforms.uCam.value.copy(camPos);
      sky.position.copy(camPos);
      stars.position.copy(camPos);
      const arr = floorMat.uniforms.uSrc.value;
      for (let i = 0; i < MAX_SRC; i++) {
        const s = sources[i];
        if (s) arr[i].set(s.x, s.y, s.z, s.level);
        else arr[i].set(0, 0, 0, 0);
      }
    },
    dispose() {
      group.traverse((n) => { n.geometry?.dispose?.(); n.material?.dispose?.(); });
    },
  };
}
