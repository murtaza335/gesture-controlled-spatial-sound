// Runs inside the mixer page: passes messages between the page and the extension.
// Chrome closes the line when it puts the extension to sleep, so it is reopened whenever it drops.
let port = null;
const toPage = (m) => window.postMessage({ source: 'spatial-mixer-ext', ...m }, location.origin);

function open() {
  try {
    port = chrome.runtime.connect({ name: 'mixer' });
  } catch {
    toPage({ type: 'stale' }); // the extension was reloaded: this page must be reloaded too
    return;
  }
  port.onMessage.addListener(toPage);
  port.onDisconnect.addListener(() => { port = null; setTimeout(open, 300); });
}
open();

window.addEventListener('message', (e) => {
  if (e.source !== window || e.data?.source !== 'spatial-mixer') return;
  if (!port) open();
  try { port?.postMessage(e.data); } catch { /* reopened on the next message */ }
});
toPage({ type: 'ready' });
