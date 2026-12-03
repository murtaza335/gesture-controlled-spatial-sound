import { CONFIG } from '../../config.js';

/**
 * WebGL renderer with ACES tone mapping, sRGB output and half-resolution bloom (passes that ship with `three`).
 * Resolves to null when WebGL is unavailable. If the post-processing passes fail to load, it renders directly.
 */
export async function createRenderer(THREE, canvas) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  } catch (err) {
    console.warn('WebGL unavailable', err);
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, CONFIG.MAX_PIXEL_RATIO));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = CONFIG.VISUAL.EXPOSURE;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  let composer = null;
  let bloom = null;
  let renderPass = null;
  try {
    const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all([
      import('three/addons/postprocessing/EffectComposer.js'),
      import('three/addons/postprocessing/RenderPass.js'),
      import('three/addons/postprocessing/UnrealBloomPass.js'),
      import('three/addons/postprocessing/OutputPass.js'),
    ]);
    const B = CONFIG.VISUAL.BLOOM;
    // multisampled off-screen targets: the main canvas's antialiasing doesn't reach the picture drawn for bloom
    const target = new THREE.WebGLRenderTarget(256, 256, { type: THREE.HalfFloatType, samples: 4 });
    composer = new EffectComposer(renderer, target);
    renderPass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
    bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), B.STRENGTH, B.RADIUS, B.THRESHOLD); // works at half resolution internally
    composer.addPass(renderPass);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  } catch (err) {
    console.warn('Post-processing unavailable, drawing without bloom', err);
    composer = null;
  }

  let size = { w: 0, h: 0 };

  // The browser can take the graphics card away (driver reset, GPU switch, memory pressure). Stop drawing while it is
  // gone; three.js re-creates its GPU resources when it comes back, and the off-screen targets are rebuilt below.
  let lost = false;
  const hooks = { onLost: null, onRestored: null };
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); // allows the browser to restore it
    lost = true;
    hooks.onLost?.();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    if (composer) {
      composer.renderTarget1.dispose();
      composer.renderTarget2.dispose();
      composer.setSize(size.w || canvas.width, size.h || canvas.height);
    }
    renderer.info.autoReset = false; // three.js made a fresh info object on restore
    lost = false;
    hooks.onRestored?.();
  });

  return {
    renderer,
    get lost() { return lost; },
    /** Callbacks for losing and regaining the graphics context. */
    onContext({ onLost, onRestored }) {
      hooks.onLost = onLost ?? null;
      hooks.onRestored = onRestored ?? null;
    },
    get bloomOn() { return !!composer && bloom.enabled; },
    setBloom(on) { if (bloom) bloom.enabled = on; },
    /**
     * Applies a quality tier's settings ({samples, bloom, pixelRatio}; see qualityGovernor.js).
     * Returns true when the pixel ratio changed, so the caller can re-measure.
     */
    setDetail({ samples = 0, bloom: bloomOn = true, pixelRatio = CONFIG.MAX_PIXEL_RATIO }) {
      if (bloom) bloom.enabled = bloomOn;
      if (composer) {
        for (const t of [composer.renderTarget1, composer.renderTarget2]) {
          if (t.samples !== samples) {
            t.samples = samples;
            t.dispose(); // rebuilt with the new sample count on next use
          }
        }
      }
      const ratio = Math.min(window.devicePixelRatio || 1, pixelRatio);
      if (ratio === renderer.getPixelRatio()) return false;
      renderer.setPixelRatio(ratio);
      if (size.w) {
        renderer.setSize(size.w, size.h, false);
        composer?.setPixelRatio?.(ratio);
        composer?.setSize(size.w, size.h);
      }
      return true;
    },
    setSize(w, h) {
      size = { w, h };
      renderer.setSize(w, h, false);
      composer?.setSize(w, h);
    },
    render(scene, camera) {
      if (lost) return;
      if (composer) {
        renderPass.scene = scene;
        renderPass.camera = camera;
        composer.render();
      } else {
        renderer.render(scene, camera);
      }
    },
  };
}
