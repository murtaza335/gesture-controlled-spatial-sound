import { describe, it, expect } from 'vitest';
import { engine } from '../src/audio/engine.js';
import { PARAMS } from '../src/audio/params.js';
import { CONFIG } from '../src/config.js';

describe('paramDefault', () => {
  it('uses the normal default when no track is loaded or the track has none', () => {
    engine.currentTrack = null;
    expect(engine.paramDefault('reverb')).toBe(PARAMS.reverb.default);
    engine.currentTrack = { name: 'Demo Band', stems: [] };
    expect(engine.paramDefault('reverb')).toBe(PARAMS.reverb.default);
  });
  it('lets a track start with its own value, so Reset goes back to it', () => {
    engine.currentTrack = { name: 'my song', stems: [], defaults: { reverb: CONFIG.IMPORT_REVERB } };
    expect(engine.paramDefault('reverb')).toBe(CONFIG.IMPORT_REVERB);
    expect(engine.paramDefault('bass')).toBe(PARAMS.bass.default); // everything else is unchanged
  });
  it('starts imported songs and live tabs dry', () => {
    expect(CONFIG.IMPORT_REVERB).toBe(0);
    expect(PARAMS.reverb.default).toBeGreaterThan(0); // the demos keep theirs
  });
});
