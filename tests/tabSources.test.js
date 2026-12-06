import { describe, it, expect } from 'vitest';
import { serviceOf, pickMusicTabs, cleanTitle } from '../src/audio/tabSources.js';

describe('tabSources', () => {
  it('recognises Spotify and YouTube only', () => {
    expect(serviceOf('https://open.spotify.com/track/1').id).toBe('spotify');
    expect(serviceOf('https://www.youtube.com/watch?v=x').id).toBe('youtube');
    expect(serviceOf('https://music.youtube.com/watch?v=x').id).toBe('ytmusic');
    expect(serviceOf('https://example.com')).toBeNull();
    expect(serviceOf('not a url')).toBeNull();
  });

  it('puts playing tabs first and drops idle YouTube browsing pages', () => {
    const out = pickMusicTabs([
      { id: 1, url: 'https://open.spotify.com/', title: 'Spotify', audible: false },
      { id: 2, url: 'https://www.youtube.com/', title: 'YouTube', audible: false },
      { id: 3, url: 'https://www.youtube.com/watch?v=a', title: '(3) Song - YouTube', audible: true },
      { id: 4, url: 'https://example.com', title: 'x', audible: true },
    ]);
    expect(out.map((t) => t.id)).toEqual([3, 1]);
    expect(out[0].title).toBe('Song');
    expect(out[0].playing).toBe(true);
  });

  it('cleans titles', () => {
    expect(cleanTitle('Track • Artist | Spotify', 'Spotify')).toBe('Track • Artist');
    expect(cleanTitle('', 'Spotify')).toBe('Spotify');
  });
});
