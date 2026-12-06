import { describe, it, expect } from 'vitest';
import { cameraStatus } from '../src/input/cameraStatus.js';

const base = { supported: true, hasDevice: true, permission: 'prompt', on: false, busy: false };

describe('cameraStatus', () => {
  it('is ready when a camera can be asked for', () => {
    expect(cameraStatus(base)).toMatchObject({ state: 'ready', canToggle: true });
    expect(cameraStatus({ ...base, hasDevice: null, permission: null }).state).toBe('ready');
  });
  it('shows in use whenever the stream is running, whatever else is true', () => {
    expect(cameraStatus({ ...base, on: true })).toMatchObject({ state: 'on', canToggle: true });
    expect(cameraStatus({ ...base, on: true, permission: 'denied' }).state).toBe('on');
  });
  it('locks the button while starting', () => {
    expect(cameraStatus({ ...base, busy: true })).toMatchObject({ state: 'starting', canToggle: false });
  });
  it('says so when unsupported, blocked or missing', () => {
    expect(cameraStatus({ ...base, supported: false })).toMatchObject({ state: 'unsupported', canToggle: false });
    expect(cameraStatus({ ...base, permission: 'denied' })).toMatchObject({ state: 'blocked', canToggle: true });
    expect(cameraStatus({ ...base, hasDevice: false })).toMatchObject({ state: 'none', canToggle: true });
  });
});
