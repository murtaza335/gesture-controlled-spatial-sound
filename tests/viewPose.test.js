import { describe, it, expect } from 'vitest';
import { resolveView, deadzone, fovFor } from '../src/mapping/viewPose.js';
import { worldToHead } from '../src/mapping/headPose.js';
import { sphericalToCartesian } from '../src/mapping/handToAudio.js';

const cfg = { LOOK_GAIN: 1.5, LOOK_GAIN_PITCH: 0.6, DEAD_ZONE_DEG: 0, MAX_PITCH: 70 };
const pose = (o = {}) => ({ yaw: 0, pitch: 0, roll: 0, x: 0, y: 0, z: 0, ...o });
const near = (a, b, eps = 1e-6) => expect(Math.abs(a - b)).toBeLessThan(eps);

describe('resolveView', () => {
  it('plan example: 30° head turn, gain 1.5 → camera 45°, listener 75°', () => {
    const v = resolveView({ head: pose({ yaw: 30 }), inside: 1, cfg });
    near(v.camera.yaw, 45);
    near(v.listener.yaw, 75);
  });

  it('outside view equals plain head tracking', () => {
    const h = pose({ yaw: 33, pitch: -8, roll: 5, x: 0.1, y: 0.02, z: -0.2 });
    const v = resolveView({ head: h, inside: 0, manual: { yaw: 50, pitch: 10 }, cfg });
    expect(v.camera.yaw).toBe(0);
    expect(v.listener).toEqual(h);
  });

  it('no head (hands): camera and listener face the same way', () => {
    const v = resolveView({ head: null, manual: { yaw: 70, pitch: 12 }, inside: 1, cfg });
    near(v.camera.yaw, 70);
    near(v.listener.yaw, 70);
    near(v.camera.pitch, v.listener.pitch);
  });

  it('dead zone ignores small turns and has no jump at its edge', () => {
    const c = { ...cfg, DEAD_ZONE_DEG: 3 };
    expect(deadzone(2, 3)).toBe(0);
    near(deadzone(-5, 3), -2);
    near(resolveView({ head: pose({ yaw: 3.0001 }), inside: 1, cfg: c }).camera.yaw, 0, 1e-3);
    near(resolveView({ head: pose({ yaw: 2 }), inside: 1, cfg: c }).camera.yaw, 0);
  });

  it('pitch uses its own lower gain and is clamped', () => {
    near(resolveView({ head: pose({ pitch: 10 }), inside: 1, cfg }).camera.pitch, 6);
    near(resolveView({ head: null, manual: { yaw: 0, pitch: 200 }, inside: 1, cfg }).camera.pitch, 70);
  });

  it('roll only affects the ears; leaning moves both equally', () => {
    const v = resolveView({ head: pose({ roll: 12, x: 0.3, z: -0.1 }), inside: 1, cfg });
    expect(v.camera.roll).toBe(0);
    expect(v.listener.roll).toBe(12);
    expect(v.camera.x).toBe(v.listener.x);
    expect(v.camera.z).toBe(v.listener.z);
  });

  it('reduced motion: no amplified look and no camera drift, ears still follow the head', () => {
    const v = resolveView({ head: pose({ yaw: 30, x: 0.3 }), inside: 1, reducedMotion: true, cfg });
    expect(v.camera.yaw).toBe(0);
    expect(v.camera.x).toBe(0);
    near(v.listener.yaw, 30);
    near(v.listener.x, 0.3);
  });

  it('blend eases camera and listener together', () => {
    const v = resolveView({ head: pose({ yaw: 20 }), inside: 0.5, cfg });
    near(v.camera.yaw, 15);
    near(v.listener.yaw, 35);
  });

  it('a sound at the screen centre is always heard from the screen direction', () => {
    for (const headYaw of [-40, -10, 0, 25, 40]) {
      for (const manual of [0, 30, -80]) {
        const v = resolveView({ head: pose({ yaw: headYaw }), manual: { yaw: manual, pitch: 0 }, inside: 1, cfg });
        // sound exactly where the camera looks
        const room = sphericalToCartesian(v.camera.yaw, 0, 2);
        const p = worldToHead(room, v.listener);
        // the screen is straight ahead of the body, i.e. at angle −headYaw from the (turned) head
        const heardAz = (Math.atan2(p.x, -p.z) * 180) / Math.PI;
        near(heardAz, -headYaw, 1e-4);
      }
    }
  });
});

describe('fovFor', () => {
  it('keeps 60° vertical on a normal screen and caps the horizontal at 90° on wide ones', () => {
    const c = { FOV: 60, MAX_HFOV: 90 };
    near(fovFor(1, c), 60);
    const wide = fovFor(2.04, c);
    const hfov = (2 * Math.atan(Math.tan((wide * Math.PI) / 360) * 2.04) * 180) / Math.PI;
    expect(hfov).toBeLessThanOrEqual(90.0001);
  });
});
