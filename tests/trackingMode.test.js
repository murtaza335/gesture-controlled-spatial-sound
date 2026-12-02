import { describe, it, expect } from 'vitest';
import { activeTracker, enableHead, disableHead, requestInput } from '../src/mapping/trackingMode.js';

describe('activeTracker', () => {
  it('never runs two trackers: head wins whenever it is on', () => {
    for (const inputMode of ['camera', 'mouse']) {
      for (const hasHandTracker of [true, false]) {
        expect(activeTracker({ headOn: true, inputMode, hasHandTracker })).toBe('head');
      }
    }
  });
  it('hands run only in camera mode with a hand tracker', () => {
    expect(activeTracker({ headOn: false, inputMode: 'camera', hasHandTracker: true })).toBe('hands');
    expect(activeTracker({ headOn: false, inputMode: 'camera', hasHandTracker: false })).toBe('none');
    expect(activeTracker({ headOn: false, inputMode: 'mouse', hasHandTracker: true })).toBe('none');
  });
});

describe('enable / disable', () => {
  it('turning on switches to mouse and remembers the previous mode', () => {
    expect(enableHead({ inputMode: 'camera' })).toEqual({ inputMode: 'mouse', restore: 'camera' });
    expect(enableHead({ inputMode: 'mouse' })).toEqual({ inputMode: 'mouse', restore: 'mouse' });
  });
  it('turning off restores camera mode only when hands can run', () => {
    expect(disableHead({ restore: 'camera', hasHandTracker: true }).inputMode).toBe('camera');
    expect(disableHead({ restore: 'camera', hasHandTracker: false }).inputMode).toBe('mouse');
    expect(disableHead({ restore: 'mouse', hasHandTracker: true }).inputMode).toBe('mouse');
  });
});

describe('requestInput', () => {
  it('choosing camera while the add-on is on turns it off', () => {
    expect(requestInput({ headOn: true, mode: 'camera' })).toEqual({ turnHeadOff: true, inputMode: 'camera' });
  });
  it('mouse while on, and anything while off, is unchanged', () => {
    expect(requestInput({ headOn: true, mode: 'mouse' }).turnHeadOff).toBe(false);
    expect(requestInput({ headOn: false, mode: 'camera' }).turnHeadOff).toBe(false);
  });
});
