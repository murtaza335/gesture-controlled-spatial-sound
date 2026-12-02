import { describe, it, expect } from 'vitest';
import { createHeadFilter } from '../src/filters/headFilter.js';
import { CONFIG } from '../src/config.js';
import { makeNeutral } from '../src/mapping/headPose.js';

const cfg = CONFIG.HEAD;
const at = (yaw, extra = {}) => ({ ...makeNeutral(), yaw, ...extra });

/** Feeds `ms` of samples at 30 Hz from `t0`, with yaw given by fn(t). Returns the end time. */
function feed(f, t0, ms, fn) {
  let t = t0;
  for (; t <= t0 + ms; t += 33) f.push(t, at(fn(t - t0)));
  return t - 33;
}

describe('headFilter', () => {
  it('stays steady on a still head', () => {
    const f = createHeadFilter(cfg);
    const end = feed(f, 0, 2000, () => 10);
    const { pose, status } = f.poseAt(end);
    expect(status).toBe('tracking');
    expect(pose.yaw).toBeCloseTo(10, 1);
  });

  it('smooths small noise', () => {
    const f = createHeadFilter(cfg);
    let i = 0;
    const end = feed(f, 0, 3000, () => 10 + (i++ % 2 ? 0.6 : -0.6));
    const out = f.poseAt(end).pose.yaw;
    expect(Math.abs(out - 10)).toBeLessThan(0.4);
  });

  it('has no prediction when still and caps it when turning fast', () => {
    const still = createHeadFilter(cfg);
    const e1 = feed(still, 0, 1500, () => 0);
    expect(still.poseAt(e1).pose.yaw).toBeCloseTo(0, 2);

    const fast = createHeadFilter(cfg);
    const e2 = feed(fast, 0, 600, (dt) => dt * 0.2); // 200 deg/s
    const raw = (600 * 0.2);
    const out = fast.poseAt(e2).pose.yaw;
    // look-ahead is capped: at most MAX_PREDICT_MS of motion (≈16 deg) beyond the filtered value
    expect(out - raw).toBeLessThan(0.2 * cfg.MAX_PREDICT_MS + 1);
  });

  it('holds the pose, then eases back to neutral, when the face is lost', () => {
    const f = createHeadFilter(cfg);
    const end = feed(f, 0, 1000, () => 30);
    expect(f.poseAt(end + cfg.TRACKING_FRESH_MS + 50).status).toBe('holding');
    expect(f.poseAt(end + 1500).pose.yaw).toBeCloseTo(30, 0);
    const mid = f.poseAt(end + cfg.HOLD_LOST_MS + cfg.EASE_NEUTRAL_MS / 2);
    expect(mid.status).toBe('lost');
    expect(mid.pose.yaw).toBeGreaterThan(5);
    expect(mid.pose.yaw).toBeLessThan(25);
    expect(f.poseAt(end + cfg.HOLD_LOST_MS + cfg.EASE_NEUTRAL_MS + 100).pose.yaw).toBeCloseTo(0, 5);
  });

  it('blends in smoothly when the face returns', () => {
    const f = createHeadFilter(cfg);
    const end = feed(f, 0, 1000, () => 30);
    const back = end + 4000; // after neutral
    f.push(back, at(-30));
    const first = f.poseAt(back).pose.yaw;
    expect(Math.abs(first - 0)).toBeLessThan(1); // starts from where the output was (neutral)
    const later = f.poseAt(back + cfg.REACQUIRE_MS + 10).pose.yaw;
    expect(later).toBeLessThan(-20);
  });

  it('ignores a single outlier but accepts a persistent jump', () => {
    const f = createHeadFilter(cfg);
    let t = feed(f, 0, 1000, () => 0);
    f.push(t + 33, at(80)); // one bad sample
    t = feed(f, t + 66, 300, () => 0);
    expect(Math.abs(f.poseAt(t).pose.yaw)).toBeLessThan(1);

    const g = createHeadFilter(cfg);
    let u = feed(g, 0, 1000, () => 0);
    u = feed(g, u + 33, 400, () => 80); // it persists
    expect(g.poseAt(u).pose.yaw).toBeGreaterThan(70);
  });

  it('reset forgets everything', () => {
    const f = createHeadFilter(cfg);
    feed(f, 0, 500, () => 20);
    f.reset();
    expect(f.poseAt(600).pose.yaw).toBe(0);
    expect(f.poseAt(600).status).toBe('lost');
  });
});
