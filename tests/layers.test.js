import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { LAYERS, DRIVERS, layersFor, rangeText, layerVisible } from '../src/visuals/layerInfo.js';
import { DEFAULT_VIS, buildVisCfg } from '../src/visuals/reactivity.js';
import { defaults } from '../src/state/djSettings.js';
import { buildDjSpace } from '../src/visuals/three/worlds/djSpace.js';
import { buildStillLake } from '../src/visuals/three/worlds/stillLake.js';
import { buildStoneHall } from '../src/visuals/three/worlds/stoneHall.js';

describe('layer descriptions', () => {
  it('have unique ids per world, a known driver and a label', () => {
    for (const [world, list] of Object.entries(LAYERS)) {
      expect(new Set(list.map((l) => l.id)).size, world).toBe(list.length);
      for (const l of list) {
        expect(DRIVERS[l.driver], `${world}/${l.id}`).toBeTruthy();
        expect(l.label.length).toBeGreaterThan(0);
        expect(l.note.length).toBeGreaterThan(0);
      }
    }
  });

  it('every id is a valid settings key (so it can be saved)', () => {
    for (const list of Object.values(LAYERS)) for (const l of list) expect(l.id).toMatch(/^[a-zA-Z0-9_-]{1,24}$/);
  });

  it('unknown worlds have no layers', () => {
    expect(layersFor('nowhere')).toEqual([]);
  });
});

describe('the rooms implement every listed layer', () => {
  const builders = { dj: buildDjSpace, lake: buildStillLake, hall: buildStoneHall };
  for (const [name, build] of Object.entries(builders)) {
    it(`${name}: setLayer exists and accepts every id, on and off, without throwing`, () => {
      const world = build(THREE, { reducedMotion: false });
      expect(typeof world.setLayer).toBe('function');
      for (const l of LAYERS[name]) {
        expect(() => world.setLayer(l.id, false), `${name}/${l.id} off`).not.toThrow();
        expect(() => world.setLayer(l.id, true), `${name}/${l.id} on`).not.toThrow();
      }
      world.dispose();
    });
  }

  it('hiding a layer really hides its objects (club lasers and wall)', () => {
    const world = buildDjSpace(THREE, {});
    const find = (pred) => { let hit = null; world.group.traverse((o) => { if (!hit && pred(o)) hit = o; }); return hit; };
    const lasers = find((o) => o.isInstancedMesh && o.count === 8 && o.geometry.type === 'CylinderGeometry'); // (the 8 speaker cabinets are boxes)
    const wall = find((o) => o.isInstancedMesh && o.count === 48 && o.geometry.type === 'BoxGeometry');
    expect(lasers.visible).toBe(true);
    world.setLayer('lasers', false);
    world.setLayer('wall', false);
    expect(lasers.visible).toBe(false);
    expect(wall.visible).toBe(false);
    world.setLayer('lasers', true);
    expect(lasers.visible).toBe(true);
    expect(wall.visible).toBe(false);
  });
});

describe('range text', () => {
  const cfg = buildVisCfg(defaults().vis);
  it('names the default ranges the visuals have always used', () => {
    expect(rangeText('bass', cfg)).toMatch(/^30 Hz – 14\d Hz$/);
    expect(rangeText('mid', cfg)).toMatch(/^14\d Hz – 2\.[45] kHz$/);
    expect(rangeText('high', cfg)).toMatch(/^2\.[45] kHz – 16 kHz$/);
  });

  it('follows the crossovers', () => {
    const wide = buildVisCfg({ ...defaults().vis, lowMid: 300 });
    expect(rangeText('bass', wide)).toMatch(/^30 Hz – (2\d\d|3\d\d) Hz$/);
  });

  it('is empty for drivers that are not a range', () => {
    expect(rangeText('wave', DEFAULT_VIS)).toBe('');
    expect(rangeText('hit', DEFAULT_VIS)).toBe('');
  });
});

describe('layerVisible', () => {
  it('is on unless switched off', () => {
    expect(layerVisible('a', {}, null)).toBe(true);
    expect(layerVisible('a', { a: false }, null)).toBe(false);
    expect(layerVisible('a', { b: false }, null)).toBe(true);
  });

  it('solo hides every other layer', () => {
    expect(layerVisible('a', {}, 'a')).toBe(true);
    expect(layerVisible('b', {}, 'a')).toBe(false);
  });

  it('a layer switched off stays off even when it is the solo', () => {
    expect(layerVisible('a', { a: false }, 'a')).toBe(false);
  });
});
