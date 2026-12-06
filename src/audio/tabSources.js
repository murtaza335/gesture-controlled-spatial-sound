// Which open browser tabs are music tabs? Pure helpers (tested in Node). The companion extension (extension/) supplies the raw tabs.

const SERVICES = [
  { id: 'spotify', name: 'Spotify', test: (h) => h === 'open.spotify.com' },
  { id: 'youtube', name: 'YouTube', test: (h) => h === 'www.youtube.com' || h === 'youtube.com' || h === 'm.youtube.com' },
  { id: 'ytmusic', name: 'YouTube Music', test: (h) => h === 'music.youtube.com' },
];

/** The music service a URL belongs to, or null. */
export function serviceOf(url) {
  let host;
  try { host = new URL(url).hostname; } catch { return null; }
  return SERVICES.find((s) => s.test(host)) ?? null;
}

/**
 * Raw tabs ({ id, url, title, audible }) -> the music tabs to offer, playing ones first.
 * YouTube pages that are not videos (home, search) are skipped unless they are making sound.
 */
export function pickMusicTabs(tabs) {
  const out = [];
  for (const t of tabs ?? []) {
    const svc = serviceOf(t.url);
    if (!svc) continue;
    const isWatch = svc.id !== 'youtube' || /\/(watch|shorts|live)/.test(t.url);
    if (!t.audible && !isWatch && svc.id === 'youtube') continue;
    out.push({
      id: t.id,
      service: svc.id,
      serviceName: svc.name,
      title: cleanTitle(t.title, svc.name),
      playing: !!t.audible,
    });
  }
  return out.sort((a, b) => Number(b.playing) - Number(a.playing));
}

/** "Song - YouTube" -> "Song". */
export function cleanTitle(title, serviceName) {
  const t = String(title ?? '').replace(/^\(\d+\)\s*/, '').trim();
  const stripped = t.replace(/\s*[-–|]\s*(YouTube Music|YouTube|Spotify)\s*$/i, '').trim();
  return stripped || t || serviceName;
}
