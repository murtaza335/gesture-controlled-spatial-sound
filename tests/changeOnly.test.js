import { describe, it, expect } from 'vitest';
import { setVar, setClass, setText, setStyle } from '../src/ui/changeOnly.js';

/** A stand-in element that counts writes. */
function fakeEl() {
  const el = { writes: 0, classes: new Set(), vars: {}, style: {}, _text: '' };
  el.style.setProperty = (k, v) => { el.writes++; el.vars[k] = v; };
  el.classList = { toggle: (c, on) => { el.writes++; if (on) el.classes.add(c); else el.classes.delete(c); } };
  Object.defineProperty(el, 'textContent', { get: () => el._text, set: (v) => { el.writes++; el._text = v; } });
  return el;
}

describe('changeOnly', () => {
  it('writes a CSS variable only when it changes', () => {
    const el = fakeEl();
    setVar(el, '--lvl', '0.20');
    setVar(el, '--lvl', '0.20');
    setVar(el, '--lvl', '0.30');
    expect(el.writes).toBe(2);
    expect(el.vars['--lvl']).toBe('0.30');
  });
  it('toggles a class only when it changes, per class', () => {
    const el = fakeEl();
    setClass(el, 'focused', true);
    setClass(el, 'focused', 1);
    setClass(el, 'grabbed', false);
    setClass(el, 'grabbed', false);
    setClass(el, 'focused', false);
    expect(el.writes).toBe(3);
    expect([...el.classes]).toEqual([]);
  });
  it('writes text and style only when they change', () => {
    const el = fakeEl();
    setText(el, 'a');
    setText(el, 'a');
    setStyle(el, 'transform', 'scaleX(1)');
    setStyle(el, 'transform', 'scaleX(1)');
    expect(el.writes).toBe(1);
    expect(el.textContent).toBe('a');
    expect(el.style.transform).toBe('scaleX(1)');
  });
  it('ignores a missing element', () => {
    expect(() => { setVar(null, '--x', '1'); setClass(undefined, 'a', true); setText(null, 'x'); }).not.toThrow();
  });
});
