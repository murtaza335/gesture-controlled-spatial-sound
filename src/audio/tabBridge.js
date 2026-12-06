import { pickMusicTabs } from './tabSources.js';

// The mixer's side of the companion extension (extension/). With no extension installed nothing ever arrives,
// `installed` stays false and the app falls back to the browser's own tab picker.

/**
 * @param {(state: { installed: boolean, tabs: Array }) => void} onChange called whenever the list changes
 */
export function createTabBridge(onChange, onStream = () => {}, win = typeof window !== 'undefined' ? window : null) {
  const state = { installed: false, stale: false, tabs: [] };
  const waiting = new Map(); // tabId -> { resolve, reject }
  if (!win) return { state, connect: () => Promise.reject(new Error('no window')), refresh() {} };

  const send = (msg) => win.postMessage({ source: 'spatial-mixer', ...msg }, win.location.origin);

  win.addEventListener('message', (e) => {
    const m = e.data;
    if (e.source !== win || m?.source !== 'spatial-mixer-ext') return;
    if (m.type === 'ready') { state.installed = true; send({ type: 'list' }); onChange(state); }
    if (m.type === 'tabs') { state.installed = true; state.tabs = pickMusicTabs(m.tabs); onChange(state); }
    if (m.type === 'stale') { state.stale = true; onChange(state); }
    if (m.type === 'stream') {
      if (waiting.has(m.tabId)) waiting.get(m.tabId).resolve(m.streamId);
      else onStream(m.streamId, m.tabId); // the user clicked the extension icon on the music tab
    }
    if (m.type === 'error') waiting.get(m.tabId)?.reject?.(Object.assign(new Error(m.message), { name: 'ExtensionError' }));
  });
  setInterval(() => send({ type: 'list' }), 3000); // keeps the list fresh even if a push was missed
  send({ type: 'list' }); // in case the extension was ready before this page listened

  return {
    state,
    refresh: () => send({ type: 'list' }),
    /** Asks the extension for a one-use stream id for this tab (a pass to listen to it). */
    connect(tabId) {
      return new Promise((resolve, reject) => {
        const t = setTimeout(() => { waiting.delete(tabId); reject(Object.assign(new Error('no answer'), { name: 'ExtensionError' })); }, 4000);
        waiting.set(tabId, {
          resolve: (id) => { clearTimeout(t); waiting.delete(tabId); resolve(id); },
          reject: (e) => { clearTimeout(t); waiting.delete(tabId); reject(e); },
        });
        send({ type: 'capture', tabId });
      });
    },
  };
}
