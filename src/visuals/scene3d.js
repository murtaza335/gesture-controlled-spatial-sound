import { CONFIG } from '../config.js';
import { sphericalToCartesian } from '../mapping/handToAudio.js';
import { createRenderer } from './three/renderer.js';
import { createCameraRig, SCALE } from './three/cameraRig.js';
import { createSoundObject } from './three/soundObjects.js';
import { buildStillLake, FLOOR_Y } from './three/worlds/stillLake.js';
import { buildDjSpace } from './three/worlds/djSpace.js';
import { buildStoneHall } from './three/worlds/stoneHall.js';
import { createFlashLimiter } from './flashLimiter.js';
import { controlsAlpha } from './controlsFade.js';
import { DEFAULT_VIS, shapeBand, meanBands, approach } from './reactivity.js';
import { layersFor, layerVisible } from './layerInfo.js';
import { createListenerAvatar } from './three/listenerAvatar.js';
import { createHand3d } from './three/hand3d.js';
import { worldsToDispose } from './worldCache.js';
import { PARAMS } from '../audio/params.js';
import { resolveColors } from './roomStyles.js';
import { defaults as djDefaults } from '../state/djSettings.js';

const NEUTRAL_ROOM = djDefaults().room;

const BARS = 64;
const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
const clamp01 = (v) => Math.min(1, Math.max(0, v));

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
  // worlds are built the first time they are shown; the one not in use is hidden
  const builders = { lake: buildStillLake, dj: buildDjSpace, hall: buildStoneHall };
  const worlds = {};
  const hiddenAt = {}; // world name → ms it was hidden (absent while on show)
  let reveal = { moon: 1, aurora: 1 }; // set by the story; applied to the lake whenever it exists
  let worldName = null;
  let world = null;
  let pixelScale = 30;
  function useWorld(name) {
    if (!builders[name] || name === worldName) return;
    if (!worlds[name]) {
      worlds[name] = builders[name](THREE, { reducedMotion: reduceMotion });
      worlds[name].setPixelScale(pixelScale * 0.4);
      worlds[name].setReveal?.(reveal); // (the lake: how much of the moon and aurora the story has shown)
      scene.add(worlds[name].group);
    }
    for (const [k, w] of Object.entries(worlds)) {
      w.group.visible = k === name;
      if (k === name) delete hiddenAt[k];
      else hiddenAt[k] ??= performance.now(); // when it went out of sight: it is thrown away after 30 s
    }
    worldName = name;
    world = worlds[name];
    scene.background = world.background;
    scene.fog = world.fog ?? null; // only the hall has haze
  }
  useWorld('lake');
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

  // the listener: a head with headphones (outside view; optional small corner view while inside)
  const avatar = createListenerAvatar(THREE, { floorY: FLOOR_Y, reducedMotion: reduceMotion });
  scene.add(avatar.group);
  const earBuf = { l: new Uint8Array(256), r: new Uint8Array(256) };
  const earLevel = (an, buf) => {
    if (!an) return 0;
    an.getByteTimeDomainData(buf);
    let sq = 0;
    for (let i = 0; i < buf.length; i++) { const x = (buf[i] - 128) / 128; sq += x * x; }
    return Math.min(1, Math.sqrt(sq / buf.length) * 2.5);
  };
  const pipCam = new THREE.PerspectiveCamera(38, 1, 0.1, 50);

  // frequency ring (outside view only): mirrored left/right so it is symmetrical, bass in front, treble behind
  const ring = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, 1, 0.05), new THREE.MeshBasicMaterial({ color: 0xffffff }), BARS);
  const col = new THREE.Color();
  for (let i = 0; i < BARS; i++) {
    const b = Math.min(i, BARS - i) / (BARS / 2);
    ring.setColorAt(i, col.setHSL((25 + 185 * b) / 360, 0.9, 0.58, THREE.SRGBColorSpace));
  }
  ring.position.y = FLOOR_Y + 0.02;
  scene.add(ring);
  // distance rings on the ground (inside view): one per metre, so distance has something to be measured against
  const RING_M = [1, 2, 3, 4, 5];
  const distRings = RING_M.map((m) => {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(m * SCALE - 0.012, m * SCALE + 0.012, 96),
      new THREE.MeshBasicMaterial({ color: 0x9bb8ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = FLOOR_Y + 0.015;
    scene.add(mesh);
    return { m, mesh };
  });
  // tone arc: a dial round the focused sound showing the selected setting (a faint track and a bright filled part)
  const ARC_N = 64;
  const ARC_SWEEP = Math.PI * 1.5; // 270°, open at the bottom
  const arcPts = (n) => {
    const a = new Float32Array((n + 1) * 3);
    for (let i = 0; i <= n; i++) {
      const th = -ARC_SWEEP / 2 + (i / n) * ARC_SWEEP; // from lower-left, over the top, to lower-right
      a.set([-Math.sin(th), Math.cos(th), 0], i * 3);
    }
    return a;
  };
  const arcGeo = (n) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(arcPts(n), 3));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2);
    return g;
  };
  const arc = new THREE.Group();
  const arcTrack = new THREE.Line(arcGeo(ARC_N), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.18, depthWrite: false }));
  const arcFill = new THREE.Line(arcGeo(ARC_N), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending }));
  arcTrack.frustumCulled = false;
  arcFill.frustumCulled = false;
  arc.add(arcTrack, arcFill);
  arc.visible = false;
  scene.add(arc);
  const hand3d = createHand3d(THREE, scene);
  const handAt = new THREE.Vector3();
  const arcColor = new THREE.Color();
  let arcAlpha = 0;
  const dummy = new THREE.Object3D();
  const bars = new Float32Array(BARS);
  let freq = null;

  // sounds
  const nodes = new Map(); // id → { obj, label, marker }
  let detail = { particles: 1 }; // the current quality tier's settings (qualityGovernor.js)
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
    obj.setParticles(detail.particles);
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
    pixelScale = px;
    for (const w of Object.values(worlds)) w.setPixelScale(px * 0.4);
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  rend.renderer.info.autoReset = false; // (three.js makes a new info object after a context restore: renderer.js sets this again)
  const stats = { ms: 0, drawCalls: 0, triangles: 0, worlds: 0 };

  const tmp = new THREE.Vector3();
  const local = new THREE.Vector3();

  // What the music is doing right now, shared by every world: smoothed bass / mid / high, the wave shape,
  // log-spaced bands, and when the last bass hit landed.
  const audio = { bass: 0, mid: 0, high: 0, hit: 0, hitAge: 99, wave: null, bands: new Float32Array(BARS), rms: 0, all: 0, src: 0 };
  // the layer switches (legend panel): re-applied when they change or when another room comes into view
  let appliedRoom = null;
  let appliedThemeWorld = null;
  let appliedLayers = null;
  let appliedSolo = null;
  let appliedWorld = null;
  let ringOn = true; // the lake's frequency ring belongs to the scene, not the room
  const flashLimiter = createFlashLimiter({ reduced: reduceMotion });
  let bassAvg = 0;
  let lastHitT = -99;
  function analyse(master, t, dt, sampleRate, cfg = DEFAULT_VIS) {
    if (!master) return;
    if (!freq) freq = new Uint8Array(master.frequencyBinCount);
    master.getByteFrequencyData(freq);
    if (!audio.wave) audio.wave = new Uint8Array(master.fftSize);
    master.getByteTimeDomainData(audio.wave);
    const k = cfg.sens * cfg.gain; // the wave ribbons follow the sensitivity too
    if (Math.abs(k - 1) > 1e-3) {
      const w = audio.wave;
      for (let i = 0; i < w.length; i++) w[i] = Math.max(0, Math.min(255, 128 + (w[i] - 128) * k));
    }
    const binHz = sampleRate / master.fftSize;
    const lo = Math.log(30);
    const hi = Math.log(16000);
    for (let b = 0; b < BARS; b++) {
      const i0 = Math.floor(Math.exp(lo + ((hi - lo) * b) / BARS) / binHz);
      const i1 = Math.max(i0, Math.floor(Math.exp(lo + ((hi - lo) * (b + 1)) / BARS) / binHz));
      let m = 0;
      for (let i = i0; i <= Math.min(i1, freq.length - 1); i++) m = Math.max(m, freq[i]);
      audio.bands[b] = shapeBand(m / 255, b, cfg); // sensitivity, gate and per-range trim (reactivity.js)
    }
    let sq = 0;
    for (let i = 0; i < audio.wave.length; i++) { const x = (audio.wave[i] - 128) / 128; sq += x * x; }
    audio.rms = Math.sqrt(sq / audio.wave.length);
    audio.all = meanBands(audio.bands, 0, BARS);
    const bass = meanBands(audio.bands, 0, cfg.bassEnd);
    audio.bass = approach(audio.bass, bass, cfg, dt);
    audio.mid = approach(audio.mid, meanBands(audio.bands, cfg.bassEnd, cfg.midEnd), cfg, dt);
    audio.high = approach(audio.high, meanBands(audio.bands, cfg.midEnd, BARS), cfg, dt);
    // a hit = bass jumps well above its recent average
    // (the flash limiter caps big flashes at 3 per second and blocks them under reduced motion)
    if (bass - bassAvg > 0.07 && bass > 0.35 && t - lastHitT > 0.22 && flashLimiter.accept(t)) lastHitT = t;
    bassAvg = damp(bassAvg, bass, 4, dt);
    audio.hitAge = t - lastHitT;
    audio.hit = audio.hitAge < 0.05 ? 1 : Math.max(0, 1 - audio.hitAge / 0.4);
  }

  /** A small view of the listener from the front, in the top-left corner (inside view only; the corner the other cards leave free). */
  function drawPip(hp, roomSet, levels, dt) {
    const r = rend.renderer;
    const size = Math.round(Math.min(W, H) * 0.3);
    avatar.update({ pose: hp, show: true, settings: roomSet.listener, colorA: resolveColors(roomSet).a, colorB: resolveColors(roomSet).b, levels, dt });
    const k = avatar.parts.body.scale.x;
    pipCam.position.set(0.15 * k, 0.1 * k, -2.4 * k);
    pipCam.lookAt(0, -0.1 * k, 0);
    pipCam.updateProjectionMatrix();
    const prevAuto = r.autoClear;
    r.autoClear = true; // clears just the scissored corner (to the room's background), then draws the room and the figure
    r.setScissorTest(true);
    r.setViewport(12, H - size - 12, size, size); // CSS pixels from the bottom-left: three.js applies the pixel ratio
    r.setScissor(12, H - size - 12, size, size);
    r.render(scene, pipCam);
    r.setScissorTest(false);
    r.setViewport(0, 0, W, H);
    r.autoClear = prevAuto;
    avatar.group.visible = false; // the main view (inside the figure's head) never draws it
  }

  const rayDir = new THREE.Vector3();
  return {
    resize,
    /**
     * The pointer's ray in room metres, from the camera as last drawn (outside or inside view).
     * ndcX/ndcY run from -1 (left / bottom) to +1 (right / top). Same shape as mapping/picking.js screenToRay.
     */
    rayAt(ndcX, ndcY) {
      rayDir.set(ndcX, ndcY, 0.5).unproject(camera).sub(camera.position).normalize();
      const o = camera.position;
      return { origin: { x: o.x / SCALE, y: o.y / SCALE, z: o.z / SCALE }, dir: { x: rayDir.x, y: rayDir.y, z: rayDir.z } };
    },
    /** Calls back when the graphics context is lost and when it is restored: ({onLost, onRestored}). */
    onContext(cb) {
      rend.onContext({ onLost: cb.onLost, onRestored: () => { resize(); cb.onRestored?.(); } });
    },
    get lost() { return rend.lost; },
    /** The story shows the moon and the aurora: { moon, aurora } each 0..1. */
    setReveal(r) {
      reveal = { moon: r.moon ?? reveal.moon, aurora: r.aurora ?? reveal.aurora };
      worlds.lake?.setReveal?.(reveal);
    },
    /** Applies a quality tier ({particles, samples, bloom, pixelRatio}). */
    /** The current level (0..1) of each part of the sound, for the legend's meters. */
    levels() {
      return { bass: audio.bass, mid: audio.mid, high: audio.high, hit: audio.hit, wave: Math.min(1, audio.rms * 2.5), bands: audio.all, source: audio.src };
    },
    setDetail(settings) {
      detail = { ...settings };
      for (const n of nodes.values()) n.obj.setParticles(detail.particles);
      avatar.setDetail(settings.particles < 0.5);
      if (rend.setDetail(settings)) resize();
    },
    render(now, dt, st, analysers, sampleRate, view, handLm = null) {
      const t = now / 1000;
      const e = rig.update(t, view, camera.aspect, reduceMotion);
      const inside = e > 0.5;

      // the listener's head turns with the user; sounds stay where they are
      const hp = st.head?.enabled ? st.head.pose : null;
      const roomSet = (st.study?.running ? null : st.dj?.room) ?? NEUTRAL_ROOM; // a study run always sees the plain club
      if (world?.setTheme && (roomSet !== appliedRoom || world !== appliedThemeWorld)) {
        appliedRoom = roomSet;
        appliedThemeWorld = world;
        world.setTheme(roomSet);
      }
      const showPip = !!roomSet.listener.pip && e >= 0.6;
      const ears = e < 0.6 || showPip ? { l: earLevel(analysers.left, earBuf.l), r: earLevel(analysers.right, earBuf.r) } : { l: 0, r: 0 };
      avatar.update({
        pose: hp,
        show: e < 0.6,
        settings: roomSet.listener,
        colorA: resolveColors(roomSet).a,
        colorB: resolveColors(roomSet).b,
        levels: ears,
        dt,
      });

      // frequency ring from the master analyser (log-spaced bands)
      useWorld(st.world ?? 'lake');
      for (const name of worldsToDispose(hiddenAt, performance.now())) {
        worlds[name].dispose();
        scene.remove(worlds[name].group);
        delete worlds[name];
        delete hiddenAt[name];
      }
      stats.worlds = Object.keys(worlds).length;
      ring.visible = e < 0.5 && worldName === 'lake' && ringOn; // the club has its own speakers and waves
      analyse(analysers.master, t, dt, sampleRate, st.visCfg);
      if (ring.visible) {
        for (let i = 0; i < BARS; i++) {
          const v = audio.bands[Math.min(BARS - 1, Math.round((Math.min(i, BARS - i) / (BARS / 2)) * (BARS - 1)))];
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
        const key = `${s.id}|${s.name}`; // a new track reuses the numbers, so the name is part of the identity
        seen.add(key);
        let n = nodes.get(key);
        if (!n) {
          n = addNode(s);
          nodes.set(key, n);
        }
        const p = sphericalToCartesian(s.az, s.el, s.dist);
        const grabbed = st.grabbedSourceId === s.id;
        n.obj.update({
          t,
          dt,
          grabbed,
          hovered: st.hoverSourceId === s.id || st.pointerHoverId === s.id,
          reduceMotion,
          focused: st.focusedSourceId === s.id,
          faced: !!(st.head?.enabled && st.head.attention && st.head.faced === s.id) || !!st.storyFaced?.includes(s.id),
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
      audio.src = lit.reduce((m, o) => Math.max(m, o.level), 0);
      const flags = st.visCfg?.layers;
      const solo = st.visCfg?.solo ?? null;
      if (flags !== appliedLayers || solo !== appliedSolo || worldName !== appliedWorld) {
        appliedLayers = flags;
        appliedSolo = solo;
        appliedWorld = worldName;
        for (const l of layersFor(worldName)) {
          const on = layerVisible(l.id, flags, solo);
          if (l.id === 'ring') ringOn = on;
          else world.setLayer?.(l.id, on);
        }
      }
      world.update(t, camera.position, lit, audio, dt);

      // distance rings: faint when nothing is held, the ring nearest the held sound lights up
      const held = st.sources.find((s) => s.id === st.grabbedSourceId);
      for (const r of distRings) {
        const near = held ? Math.max(0, 1 - Math.abs(held.dist - r.m) / 0.6) : 0;
        r.mesh.material.opacity = damp(r.mesh.material.opacity, clamp01((e - 0.5) * 2) * (0.05 + near * 0.5), 10, dt);
        r.mesh.visible = r.mesh.material.opacity > 0.004;
      }

      // the hand, where it points in the room (the cursor is already a room direction)
      const cur = st.cursor?.right;
      if (cur && handLm && inside) {
        const hp = sphericalToCartesian(cur.az, cur.el, cur.dist);
        handAt.set(hp.x * SCALE, hp.y * SCALE, hp.z * SCALE);
      }
      hand3d.update({ lm: inside && cur ? handLm : null, at: cur && handLm && inside ? handAt : null, camera, distance: handAt.distanceTo(camera.position), holding: st.grabbedSourceId !== null, dt });

      // controls (labels and the tone arc) fade after 3 s without input, in the inside view
      const busy = st.grabbedSourceId !== null;
      const idleA = inside ? controlsAlpha(now, st.lastInputAt ?? 0, { busy }) : 1;

      // tone arc round the focused sound
      const fs = st.sources.find((s) => s.id === st.focusedSourceId);
      const fn = fs && nodes.get(`${fs.id}|${fs.name}`);
      const def = PARAMS[st.selectedParam];
      const want = inside && fn && def ? idleA : 0;
      arcAlpha = damp(arcAlpha, want, 14, dt);
      arc.visible = arcAlpha > 0.01 && !!fn;
      if (arc.visible) {
        const frac = clamp01((fs.params[st.selectedParam] - def.min) / (def.max - def.min));
        arc.position.copy(fn.obj.pos);
        arc.lookAt(camera.position);
        arc.scale.setScalar(0.42);
        arcFill.geometry.setDrawRange(0, Math.max(2, Math.round(frac * ARC_N) + 1));
        arcColor.set(fn.obj.css);
        arcFill.material.color.copy(arcColor).multiplyScalar(1.8);
        arcTrack.material.opacity = 0.18 * arcAlpha;
        arcFill.material.opacity = 0.95 * arcAlpha;
      }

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
        n.label.style.opacity = (la * idleA).toFixed(2);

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

      const t0 = performance.now();
      const info = rend.renderer.info;
      info.reset(); // the composer draws in several passes; count the whole frame
      rend.render(scene, camera);
      if (showPip && !rend.lost) drawPip(hp, roomSet, ears, dt);
      stats.ms = performance.now() - t0;
      stats.drawCalls = info.render.calls;
      stats.triangles = info.render.triangles;
      stats.geometries = info.memory.geometries;
      stats.textures = info.memory.textures;
    },
    /** Last frame's 3D cost, for the debug panel (D). */
    stats,
  };
}
