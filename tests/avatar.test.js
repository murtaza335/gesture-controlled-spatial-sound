import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { createListenerAvatar, SKIN } from '../src/visuals/three/listenerAvatar.js';
import { SKINS, defaults } from '../src/state/djSettings.js';

// the figure draws two textures on a canvas; the tests only need something that accepts the drawing calls
beforeAll(() => {
  const ctx = new Proxy({}, { get: (t, k) => (k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}) });
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
});

const L = () => ({ ...defaults().room.listener });
const frame = (a, over = {}) => a.update({ pose: null, show: true, settings: L(), colorA: '#19e6ff', colorB: '#ff26b3', levels: { l: 0, r: 0 }, dt: 1 / 60, ...over });

describe('listener avatar', () => {
  it('has a skin colour for every skin tone the settings allow', () => {
    for (const id of SKINS) expect(SKIN[id]).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it('is bigger by default than the old 0.25 m ball (head radius ≈ 0.4 m at 1.6×)', () => {
    const a = createListenerAvatar(THREE, { floorY: -1.1 });
    frame(a);
    expect(a.parts.body.scale.x).toBeCloseTo(1.6);
    a.dispose();
  });

  it('follows the size setting', () => {
    const a = createListenerAvatar(THREE, { floorY: -1.1 });
    frame(a, { settings: { ...L(), scale: 2.2 } });
    expect(a.parts.body.scale.x).toBeCloseTo(2.2);
    a.dispose();
  });

  it('turns the head with the pose, but not the shoulders', () => {
    const a = createListenerAvatar(THREE, { floorY: -1.1 });
    frame(a, { pose: { yaw: 30, pitch: 10, roll: -5 } });
    expect(a.parts.headPivot.rotation.y).toBeCloseTo((-30 * Math.PI) / 180);
    expect(a.parts.headPivot.rotation.x).toBeCloseTo((10 * Math.PI) / 180);
    expect(a.parts.shoulders.parent).toBe(a.parts.body); // not a child of the turning head
    expect(a.parts.shoulders.rotation.y).toBe(0);
    a.dispose();
  });

  it('is hidden when told not to show', () => {
    const a = createListenerAvatar(THREE, { floorY: -1.1 });
    frame(a, { show: false });
    expect(a.group.visible).toBe(false);
    frame(a, { show: true });
    expect(a.group.visible).toBe(true);
    a.dispose();
  });

  it('lights the left cup for left-ear sound and the right cup for right-ear sound', () => {
    const a = createListenerAvatar(THREE, { floorY: -1.1 });
    const cupCap = (g) => g.children[2].material; // shell, cushion, cap, yoke
    for (let i = 0; i < 60; i++) frame(a, { levels: { l: 0.8, r: 0 } });
    const [left, right] = a.parts.cups;
    expect(cupCap(left).emissiveIntensity).toBeGreaterThan(cupCap(right).emissiveIntensity + 1);
    for (let i = 0; i < 90; i++) frame(a, { levels: { l: 0, r: 0.8 } });
    expect(cupCap(right).emissiveIntensity).toBeGreaterThan(cupCap(left).emissiveIntensity + 1);
    a.dispose();
  });

  it('cups glow in the room theme colours (left = colour A, right = colour B)', () => {
    const a = createListenerAvatar(THREE, { floorY: -1.1 });
    frame(a, { colorA: '#ff0000', colorB: '#0000ff' });
    const [left, right] = a.parts.cups;
    expect(left.children[2].material.emissive.getHexString()).toBe('ff0000');
    expect(right.children[2].material.emissive.getHexString()).toBe('0000ff');
    a.dispose();
  });

  it('has a nose in front (-Z), eyes in front, and hair behind the face', () => {
    const a = createListenerAvatar(THREE, { floorY: -1.1 });
    expect(a.parts.nose.position.z).toBeLessThan(0);
    for (const e of a.parts.eyes) expect(e.position.z).toBeLessThan(0);
    expect(a.parts.hair.position.z).toBeGreaterThan(0);
    a.dispose();
  });

  it('low detail hides the small parts and back again', () => {
    const a = createListenerAvatar(THREE, { floorY: -1.1 });
    a.setDetail(true);
    expect(a.parts.cups[0].children[1].visible).toBe(false);
    a.setDetail(false);
    expect(a.parts.cups[0].children[1].visible).toBe(true);
    a.dispose();
  });
});
