import { CONFIG } from '../config.js';
import { sphericalToCartesian } from '../mapping/handToAudio.js';
import { createRenderer } from './three/renderer.js';
import { createCameraRig, SCALE } from './three/cameraRig.js';
import { createSoundObject } from './three/soundObjects.js';
import { buildStillLake, FLOOR_Y } from './three/worlds/stillLake.js';

const BARS = 64;
const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const RAD = Math.PI / 180;

/**
 * Three.js scene, same coordinates as the audio (listener at origin facing −Z).
 * Loaded lazily; resolves to null if WebGL is unavailable.
 * render() takes the resolved `view` (mapping/viewPose.js) so the picture turns exactly as the ears do.
 */
export async function createScene3d(canvas) {
  const THREE = await import('three');
  const rend = await createRenderer(THREE, canvas);
  if (!rend) return null;
  const reduceMotion = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
  const rig = createCameraRig(THREE, camera);
  const world = buildStillLake(THREE, { reducedMotion: reduceMotion });
  scene.background = world.background;
  scene.add(world.group);
  scene.add(new THREE.HemisphereLight(0x9bb8ff, 0x101830, 1.2));
  const key = new THREE.PointLight(0x9bb8ff, 18, 20);
  key.position.set(2, 4, 3);
  scene.add(key);

  // 2D overlay: labels, edge markers and the centre dot
  const ui = document.createElement('div');
  ui.className = 's3-ui';
  const reticle = document.createElement('i');
  reticle.className = 's3-reticle';
  ui.append(reticle);
  canvas.parentElement.append(ui);

  // listener head (outside view only)
  const head = new THREE.Group();
  head.position.y = 0;
  head.add(new THREE.Mesh(new THREE.SphereGeometry(0.25, 32, 24), new THREE.MeshStandardMaterial({ color: 0xaab4d0, roughness: 0.5, metalness: 0.1 })));
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 16), new THREE.MeshStandardMaterial({ color: 0xffc07a }));
  nose.rotation.x = -Math.PI / 2;
  nose.position.set(0, 0, -0.3);
  head.add(nose);
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.1), new THREE.MeshStandardMaterial({ color: 0x7aa2ff }));
    ear.position.set(sx * 0.27, 0, 0);
    head.add(ear);
  }
  scene.add(head);

  // frequency ring (outside view only): mirrored left/right so it is symmetrical, bass in front, treble behind
  const ring = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 1, 0.05), new THREE.MeshBasicMaterial({ color: 0xffffff }), BARS);
  const col = new THREE.Color();
  for (let i = 0; i < BARS; i++) {
    const b = Math.min(i, BARS - i) / (BARS / 2);
    ring.setColorAt(i, col.setHSL((25 + 185 * b) / 360, 0.9, 0.58, THREE.SRGBColorSpace));
  }
  ring.position.y = FLOOR_Y + 0.02;
  scene.add(ring);
  const dummy = new THREE.Object3D();
  const bars = new Float32Array(BARS);
  let freq = null;

  // sounds
  const nodes = new Map(); // id → { obj, label, marker }
  function addNode(s) {
    const obj = createSoundObject(THREE, scene, s);
    const label = document.createElement('span');
    label.className = 's3-label';
    label.textContent = s.name;
    label.style.setProperty('--c', obj.css);
    const marker = document.createElement('span');
    marker.className = 's3-edge';
    marker.style.setProperty('--c', obj.css);
    marker.textContent = s.name;
    ui.append(label, marker);
    obj.setPixelScale(0.02 * rend.renderer.getDrawingBufferSize(new THREE.Vector2()).y);
    return { obj, label, marker };
  }
  function removeNode(n) {
    n.obj.dispose();
    n.label.remove();
    n.marker.remove();
  }

  let W = 1;
  let H = 1;
  const size = new THREE.Vector2();
  function resize() {
    const r = canvas.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    W = r.width;
    H = r.height;
    rend.setSize(W, H);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    const px = 0.02 * rend.renderer.getDrawingBufferSize(size).y;
    for (const n of nodes.values()) n.obj.setPixelScale(px);
    world.setPixelScale(px * 0.4);
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  const tmp = new THREE.Vector3();
  const local = new THREE.Vector3();

  return {
    resize,
    render(now, dt, st, analysers, sampleRate, view) {
      const t = now / 1000;
      const e = rig.update(t, view, camera.aspect, reduceMotion);
      const inside = e > 0.5;

      // the listener's head turns with the user; sounds stay where they are
      head.visible = e < 0.6;
      head.rotation.order = 'YXZ';
      const hp = st.head?.enabled ? st.head.pose : null;
      head.rotation.set(hp ? hp.pitch * RAD : 0, hp ? -hp.yaw * RAD : 0, hp ? -hp.roll * RAD : 0);

      // frequency ring from the master analyser (log-spaced bands)
      ring.visible = e < 0.5;
      const master = analysers.master;
      if (master && ring.visible) {
        if (!freq) freq = new Uint8Array(master.frequencyBinCount);
        master.getByteFrequencyData(freq);
        const binHz = sampleRate / master.fftSize;
        const lo = Math.log(30);
        const hi = Math.log(16000);
        const band = new Float32Array(BARS);
        for (let b = 0; b < BARS; b++) {
          const i0 = Math.floor(Math.exp(lo + ((hi - lo) * b) / BARS) / binHz);
          const i1 = Math.max(i0, Math.floor(Math.exp(lo + ((hi - lo) * (b + 1)) / BARS) / binHz));
          let m = 0;
          for (let i = i0; i <= Math.min(i1, freq.length - 1); i++) m = Math.max(m, freq[i]);
          band[b] = m / 255;
        }
        for (let i = 0; i < BARS; i++) {
          const v = band[Math.min(BARS - 1, Math.round((Math.min(i, BARS - i) / (BARS / 2)) * (BARS - 1)))];
          bars[i] = v > bars[i] ? v : damp(bars[i], v, 8, dt);
          const a = (i / BARS) * Math.PI * 2;
          const h = 0.05 + bars[i] * 0.8;
          dummy.position.set(Math.sin(a) * 1.1, h / 2, -Math.cos(a) * 1.1);
          dummy.rotation.set(0, -a, 0);
          dummy.scale.set(1, h, 1);
          dummy.updateMatrix();
          ring.setMatrixAt(i, dummy.matrix);
        }
        ring.instanceMatrix.needsUpdate = true;
      }

      // sounds
      const seen = new Set();
      const lit = [];
      for (const s of st.sources) {
        seen.add(s.id);
        let n = nodes.get(s.id);
        if (!n) {
          n = addNode(s);
          nodes.set(s.id, n);
        }
        const p = sphericalToCartesian(s.az, s.el, s.dist);
        const grabbed = st.grabbedSourceId === s.id;
        n.obj.update({
          t,
          dt,
          grabbed,
          focused: st.focusedSourceId === s.id,
          faced: !!(st.head?.enabled && st.head.attention && st.head.faced === s.id),
          an: analysers.perSource.get(s.id) ?? null,
          sampleRate,
          camPos: camera.position,
          target: { x: p.x * SCALE, y: p.y * SCALE, z: p.z * SCALE },
        });
        lit.push({ x: n.obj.pos.x, y: n.obj.pos.y, z: n.obj.pos.z, level: n.obj.level });
        n.grabbed = grabbed;
      }
      for (const [id, n] of nodes) {
        if (!seen.has(id)) {
          removeNode(n);
          nodes.delete(id);
        }
      }
      world.update(t, camera.position, lit);

      // labels, edge markers, centre dot
      reticle.style.opacity = String(clamp01((e - 0.5) * 2) * 0.6);
      for (const n of nodes.values()) {
        tmp.copy(n.obj.pos).project(camera);
        const inView = tmp.z < 1 && Math.abs(tmp.x) <= 1.02 && Math.abs(tmp.y) <= 1.02;
        const px = (tmp.x * 0.5 + 0.5) * W;
        const py = (-tmp.y * 0.5 + 0.5) * H;
        let la = 0;
        if (inView) {
          la = n.grabbed ? 1 : inside ? clamp01(1 - Math.hypot(px - W / 2, py - H / 2) / CONFIG.VISUAL.LABEL_NEAR_PX) : 0.8;
          n.label.style.transform = `translate(${px.toFixed(1)}px, ${(py - 34).toFixed(1)}px) translate(-50%, -100%)`;
        }
        n.label.style.opacity = la.toFixed(2);

        let ma = 0;
        if (!inView && inside) {
          local.copy(n.obj.pos).applyMatrix4(camera.matrixWorldInverse);
          const left = local.x < 0;
          const flat = Math.hypot(local.x, local.z) || 1;
          const vy = Math.max(-0.42, Math.min(0.42, (-local.y / flat) * 0.6));
          n.marker.dataset.side = left ? 'left' : 'right';
          n.marker.style.top = `${((0.5 + vy) * 100).toFixed(1)}%`;
          ma = Math.max(CONFIG.HEAD.INSIDE.EDGE_MIN + 0.3, Math.min(1, 0.45 + n.obj.level * 0.9)) * clamp01((e - 0.5) * 2);
        }
        n.marker.style.opacity = ma.toFixed(2);
      }

      rend.render(scene, camera);
    },
  };
}
