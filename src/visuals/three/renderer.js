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
    composer = new EffectComposer(renderer);
    renderPass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
    bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), B.STRENGTH, B.RADIUS, B.THRESHOLD); // works at half resolution internally
    composer.addPass(renderPass);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  } catch (err) {
    console.warn('Post-processing unavailable, drawing without bloom', err);
    composer = null;
  }

  return {
    renderer,
    get bloomOn() { return !!composer && bloom.enabled; },
    setBloom(on) { if (bloom) bloom.enabled = on; },
    setSize(w, h) {
      renderer.setSize(w, h, false);
      composer?.setSize(w, h);
    },
    render(scene, camera) {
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
