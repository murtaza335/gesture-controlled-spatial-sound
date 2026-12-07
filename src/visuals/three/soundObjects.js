import { CONFIG } from '../../config.js';
import { sourceHue } from '../sourceColors.js';
import { analyseDue } from '../../perf/frameBudget.js';

const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
const clamp01 = (v) => Math.min(1, Math.max(0, v));

/** Shape by name so sounds can be told apart without colour. Uploaded sounds get the default orb. */
export function shapeFor(name = '') {
  const n = name.toLowerCase();
  if (/drum|kick|snare|perc|beat/.test(n)) return 'pulse';
  if (/bass/.test(n)) return 'ring';
  if (/pad|rain|string|ambient|noise/.test(n)) return 'cloud';
  if (/lead|bell|chime|synth|melody/.test(n)) return 'shard';
  return 'orb';
}

const SHELL_VERT = /* glsl */ `
uniform float uTime; uniform float uLevel; uniform float uHit;
varying vec3 vN; varying vec3 vV;
void main() {
  vec3 p = position;
  float w = sin(p.x * 18.0 + uTime * 3.0) * sin(p.y * 16.0 - uTime * 2.3) * sin(p.z * 14.0 + uTime * 2.0);
  p += normal * w * (0.006 + uLevel * 0.022 + uHit * 0.015);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const SHELL_FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uGlow;
varying vec3 vN; varying vec3 vV;
void main() {
  float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
  gl_FragColor = vec4(uColor * (0.35 + f * 1.7), clamp(f * uGlow, 0.0, 1.0));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const HALO_VERT = /* glsl */ `
uniform float uTime; uniform float uLevel; uniform float uSpark; uniform float uRadius; uniform float uPx; uniform vec3 uShape;
attribute vec4 aSeed; varying float vA;
void main() {
  float ph = aSeed.w * 6.2831;
  float r = uRadius * (1.0 + 0.25 * sin(uTime * 0.8 + ph) + uLevel * 0.9);
  vec3 p = aSeed.xyz * r * uShape;
  float a = uTime * 0.3 * (0.5 + aSeed.w); float c = cos(a); float s = sin(a);
  p.xz = mat2(c, -s, s, c) * p.xz;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float tw = 0.6 + 0.4 * sin(uTime * (3.0 + aSeed.w * 6.0) + ph * 3.0);
  vA = 0.3 + uSpark * tw;
  gl_PointSize = uPx * (1.0 + uSpark * 1.5 * tw) * (0.6 + aSeed.w * 0.8) / max(-mv.z, 0.3);
  gl_Position = projectionMatrix * mv;
}`;
const HALO_FRAG = /* glsl */ `
uniform vec3 uColor; varying float vA;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, d);
  gl_FragColor = vec4(uColor * 1.6, a * vA);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Per-shape look: shell geometry + halo extent. */
function shellGeometry(THREE, shape) {
  switch (shape) {
    case 'ring': { const g = new THREE.TorusGeometry(0.2, 0.05, 20, 48); g.rotateX(Math.PI / 2); return g; }
    case 'cloud': { const g = new THREE.SphereGeometry(0.15, 28, 20); g.scale(1.5, 0.8, 1.5); return g; }
    case 'shard': { const g = new THREE.OctahedronGeometry(0.14, 1); g.scale(0.6, 1.5, 0.6); return g; }
    case 'pulse': return new THREE.SphereGeometry(0.13, 32, 24);
    default: return new THREE.SphereGeometry(0.14, 32, 24);
  }
}
const HALO = {
  orb: { radius: 0.3, shape: [1, 1, 1] },
  pulse: { radius: 0.28, shape: [1, 1, 1] },
  ring: { radius: 0.34, shape: [1.3, 0.25, 1.3] },
  cloud: { radius: 0.4, shape: [1.5, 0.7, 1.5] },
  shard: { radius: 0.3, shape: [0.6, 1.5, 0.6] },
};

/**
 * One sound in the scene: bright core, soft rim-lit shell that ripples with that sound's level, a particle halo
 * and expanding rings on sharp hits. The colour is the sound's own hue, always: loudness only changes brightness
 * and treble adds sparkle.
 */
export function createSoundObject(THREE, scene, s) {
  const shape = shapeFor(s.name);
  const color = new THREE.Color().setHSL(sourceHue(s.id) / 360, 0.85, 0.6, THREE.SRGBColorSpace);
  const group = new THREE.Group();
  const body = new THREE.Group(); // scaled and spun as a whole
  group.add(body);

  const core = new THREE.Mesh(new THREE.SphereGeometry(0.05, 20, 14), new THREE.MeshBasicMaterial({ color: color.clone() }));
  const shellMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uLevel: { value: 0 }, uHit: { value: 0 }, uColor: { value: color.clone() }, uGlow: { value: 1 } },
    vertexShader: SHELL_VERT,
    fragmentShader: SHELL_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const shell = new THREE.Mesh(shellGeometry(THREE, shape), shellMat);
  body.add(core, shell);

  // halo particles, animated entirely in the shader
  const N = CONFIG.VISUAL.HALO_PARTICLES;
  const seeds = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) {
    const u = Math.random() * 2 - 1;
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(1 - u * u);
    seeds.set([r * Math.cos(a), u, r * Math.sin(a), Math.random()], i * 4);
  }
  const hg = new THREE.BufferGeometry();
  hg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  hg.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
  hg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2);
  const H = HALO[shape];
  const haloMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uLevel: { value: 0 }, uSpark: { value: 0 }, uRadius: { value: H.radius }, uPx: { value: 30 },
      uShape: { value: new THREE.Vector3(...H.shape) }, uColor: { value: color.clone() },
    },
    vertexShader: HALO_VERT,
    fragmentShader: HALO_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const halo = new THREE.Points(hg, haloMat);
  body.add(halo);

  // rings that leave on sharp hits
  const ringGeo = new THREE.RingGeometry(0.92, 1, 56);
  const rings = Array.from({ length: 3 }, () => {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: color.clone(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    m.visible = false;
    group.add(m);
    return { mesh: m, age: 9 };
  });

  // thin tether to the listener
  const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
  const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: color.clone(), transparent: true, opacity: 0.2 }));
  // light trail: the last few places the sound was, fading towards the tail
  const TRAIL = 28;
  const trailPos = new Float32Array(TRAIL * 3);
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  trailGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 50);
  const trailCols = new Float32Array(TRAIL * 3);
  trailGeo.setAttribute('color', new THREE.BufferAttribute(trailCols, 3));
  const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  trail.frustumCulled = false;
  let trailFilled = 0;
  let trailClock = 0;
  scene.add(group, line, trail);

  const o = {
    id: s.id,
    name: s.name,
    shape,
    css: `#${color.getHexString(THREE.SRGBColorSpace)}`,
    group,
    freq: null,
    pos: new THREE.Vector3(),
    level: 0,
    avg: 0,
    scale: 1,
    hover: 0, // 0..1, eased: pointed at
    tight: 0, // 0..1, eased: held
    moving: 0, // 0..1, eased: how fast it is travelling (drives the trail)
    spark: 0,
    lastHit: -9,
    nextRing: 0,
    ready: false,
    setPixelScale(px) { haloMat.uniforms.uPx.value = px; },
    /** Fraction (0..1) of the halo particles to draw; the quality governor lowers it first. */
    setParticles(f) { hg.setDrawRange(0, Math.max(4, Math.ceil(N * Math.min(1, Math.max(0, f))))); },

    /**
     * @param {{t:number, dt:number, grabbed:boolean, focused:boolean, faced:boolean, an:AnalyserNode|null, sampleRate:number, target:{x:number,y:number,z:number}}} f
     */
    update({ t, dt, grabbed, focused, faced, hovered = false, an, sampleRate, target, camPos, reduceMotion = false }) {
      const V = CONFIG.VISUAL;
      if (!o.ready) { group.position.set(target.x, target.y, target.z); o.ready = true; }
      const k = grabbed ? 30 : 12;
      const px = group.position.x;
      const py = group.position.y;
      const pz = group.position.z;
      group.position.set(damp(px, target.x, k, dt), damp(py, target.y, k, dt), damp(pz, target.z, k, dt));
      o.pos.copy(group.position);
      const speed = Math.hypot(group.position.x - px, group.position.y - py, group.position.z - pz) / Math.max(dt, 1e-3);
      o.moving = damp(o.moving, clamp01(speed / 1.2), 8, dt);
      o.hover = damp(o.hover, hovered && !grabbed ? 1 : 0, 14, dt);
      o.tight = damp(o.tight, grabbed ? 1 : 0, 16, dt);

      // trail: sample ~30 times a second, newest point first; hidden under reduced motion
      trailClock += dt;
      if (trailClock > 1 / 30) {
        trailClock = 0;
        trailPos.copyWithin(3, 0, (TRAIL - 1) * 3);
        trailPos.set([group.position.x, group.position.y, group.position.z], 0);
        trailFilled = Math.min(TRAIL, trailFilled + 1);
        for (let i = 0; i < TRAIL; i++) {
          const f = i < trailFilled ? 1 - i / TRAIL : 0;
          trailCols[i * 3] = color.r * f * f;
          trailCols[i * 3 + 1] = color.g * f * f;
          trailCols[i * 3 + 2] = color.b * f * f;
        }
        trailGeo.attributes.position.needsUpdate = true;
        trailGeo.attributes.color.needsUpdate = true;
      }
      trail.material.opacity = reduceMotion ? 0 : Math.max(o.moving, grabbed ? 0.5 : 0) * 0.9;
      trail.visible = trail.material.opacity > 0.02; // not even drawn while it can't be seen
      haloMat.uniforms.uRadius.value = H.radius * (1 - 0.4 * o.tight); // the halo pulls in when held

      // level (overall) and treble (sparkle) from this sound's own analyser
      // read at most CONFIG.PERF.ANALYSE_HZ times a second; the smoothing below hides the steps
      let energy = o.energy ?? 0;
      let treble = o.treble ?? 0;
      if (!an) {
        energy = treble = 0;
      } else if (analyseDue(t, o.readAt ?? -Infinity, CONFIG.PERF.ANALYSE_HZ)) {
        o.readAt = t;
        if (!o.freq) o.freq = new Uint8Array(an.frequencyBinCount);
        an.getByteFrequencyData(o.freq);
        const binHz = sampleRate / an.fftSize;
        let sum = 0;
        let tsum = 0;
        let tn = 0;
        for (let i = 0; i < o.freq.length; i++) {
          sum += o.freq[i];
          if (i * binHz > 4000) { tsum += o.freq[i]; tn++; }
        }
        energy = sum / o.freq.length / 255;
        treble = tn ? tsum / tn / 255 : 0;
      }
      o.energy = energy;
      o.treble = treble;
      const lvl = clamp01(energy * 3);
      o.level = damp(o.level, lvl, 14, dt);
      o.spark = damp(o.spark, clamp01(treble * 6), 10, dt);
      const hit = lvl - o.avg > V.HIT_RISE && t - o.lastHit > V.HIT_COOLDOWN_S;
      o.avg = damp(o.avg, lvl, 3, dt);
      let hitPulse = 0;
      if (hit && lvl > 0.1) {
        o.lastHit = t;
        const r = rings[o.nextRing++ % rings.length];
        r.age = 0;
        r.mesh.visible = true;
      }
      hitPulse = Math.max(0, 1 - (t - o.lastHit) / 0.35);

      const base = (grabbed ? 1.45 : focused ? 1.2 : 1) * (1 + 0.12 * o.hover);
      const pulse = shape === 'pulse' ? hitPulse * 0.25 : hitPulse * 0.08;
      o.scale = damp(o.scale, base * (1 + o.level * 0.15 + pulse), 16, dt);
      body.scale.setScalar(o.scale);
      if (shape === 'shard') body.rotation.y = t * 0.8;
      else if (shape === 'cloud') body.rotation.y = t * 0.15;

      const boost = (faced ? 1.4 : 1) * (grabbed ? 1.3 : 1) * (1 + 0.5 * o.hover);
      core.material.color.copy(color).multiplyScalar((1.6 + o.level * 4) * boost); // >1 so the bloom picks it up
      shellMat.uniforms.uTime.value = t;
      shellMat.uniforms.uLevel.value = o.level;
      shellMat.uniforms.uHit.value = hitPulse;
      shellMat.uniforms.uGlow.value = (0.7 + o.level * 1.5) * boost;
      haloMat.uniforms.uTime.value = t;
      haloMat.uniforms.uLevel.value = o.level;
      haloMat.uniforms.uSpark.value = o.spark;

      for (const r of rings) {
        if (!r.mesh.visible) continue;
        r.age += dt;
        const u = r.age / 1.2;
        if (u >= 1) { r.mesh.visible = false; continue; }
        r.mesh.lookAt(camPos); // face the viewer so it reads as a circle, not an edge-on band
        r.mesh.scale.setScalar(0.2 + u * 0.8);
        r.mesh.material.opacity = (1 - u) * (1 - u) * 0.3;
      }

      const p = lineGeo.attributes.position;
      p.setXYZ(1, group.position.x, group.position.y, group.position.z);
      p.needsUpdate = true;
      line.material.opacity = grabbed ? 0.7 : 0.18;
    },

    dispose() {
      scene.remove(group, line, trail);
      trailGeo.dispose();
      trail.material.dispose();
      group.traverse((n) => {
        n.geometry?.dispose?.();
        n.material?.dispose?.();
      });
      lineGeo.dispose();
      line.material.dispose();
    },
  };
  return o;
}
