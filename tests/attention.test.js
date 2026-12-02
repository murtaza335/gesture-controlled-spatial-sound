import { describe, it, expect } from 'vitest';
import { createAttention, angleBetween, attentionGains } from '../src/mapping/attention.js';

const cfg = { CONE_DEG: 18, EXIT_DEG: 25, DWELL_MS: 500, BOOST_DB: 3, DUCK_DB: -3 };
const S = [{ id: 0, az: -60, el: 0 }, { id: 1, az: 0, el: 0 }, { id: 2, az: 60, el: 0 }];
const face = (yaw, pitch = 0) => ({ yaw, pitch });

describe('angleBetween', () => {
  it('is 0 when facing the source and 90 when it is to the side', () => {
    expect(angleBetween(0, 0, 0, 0)).toBeCloseTo(0, 6);
    expect(angleBetween(0, 0, 90, 0)).toBeCloseTo(90, 6);
    expect(angleBetween(60, 0, 60, 0)).toBeCloseTo(0, 6);
  });
  it('accounts for height', () => {
    expect(angleBetween(0, 20, 0, 0)).toBeCloseTo(20, 6);
  });
});

describe('attention', () => {
  it('needs the dwell time before a source counts', () => {
    const a = createAttention(cfg);
    expect(a.update(0, face(0), S).faced).toBeNull();
    const mid = a.update(250, face(0), S);
    expect(mid.faced).toBeNull();
    expect(mid.candidate).toBe(1);
    expect(mid.progress).toBeCloseTo(0.5, 6);
    expect(a.update(500, face(0), S).faced).toBe(1);
  });

  it('restarts the dwell when another source becomes the nearest', () => {
    const a = createAttention(cfg);
    a.update(0, face(0), S);
    a.update(400, face(60), S);
    expect(a.update(800, face(60), S).faced).toBeNull();
    expect(a.update(900, face(60), S).faced).toBe(2);
  });

  it('keeps the source until you look beyond the exit angle', () => {
    const a = createAttention(cfg);
    a.update(0, face(0), S);
    a.update(500, face(0), S);
    expect(a.update(600, face(22), S).faced).toBe(1); // outside the cone, inside the exit angle
    expect(a.update(700, face(30), S).faced).toBeNull();
  });

  it('chooses nothing when no source is inside the cone', () => {
    const a = createAttention(cfg);
    for (let t = 0; t < 2000; t += 100) expect(a.update(t, face(30), S).faced).toBeNull();
  });

  it('does nothing while paused, and keeps what was chosen', () => {
    const a = createAttention(cfg);
    a.update(0, face(0), S);
    a.update(500, face(0), S);
    const r = a.update(600, face(60), S, true);
    expect(r.faced).toBe(1);
    expect(r.candidate).toBeNull();
    // after the pause, the dwell for the new source starts from scratch
    a.update(700, face(60), S);
    expect(a.update(1000, face(60), S).faced).toBeNull();
  });

  it('drops a source that has disappeared', () => {
    const a = createAttention(cfg);
    a.update(0, face(0), S);
    a.update(500, face(0), S);
    expect(a.update(600, face(0), [S[0], S[2]]).faced).toBeNull();
  });
});

describe('attentionGains', () => {
  it('boosts the faced source and ducks the rest', () => {
    const g = attentionGains(1, S, cfg);
    expect([g.get(0), g.get(1), g.get(2)]).toEqual([-3, 3, -3]);
  });
  it('is flat with nothing faced', () => {
    expect([...attentionGains(null, S, cfg).values()]).toEqual([0, 0, 0]);
  });
});
