// Watches music tabs and answers the mixer page (through bridge.js).
const MUSIC = ['https://open.spotify.com/*', 'https://*.youtube.com/*'];
const ports = new Set();

async function musicTabs() {
  const tabs = await chrome.tabs.query({ url: MUSIC });
  return tabs.map((t) => ({ id: t.id, url: t.url, title: t.title, audible: !!t.audible }));
}

async function pushTabs() {
  if (!ports.size) return;
  const tabs = await musicTabs();
  for (const p of ports) p.postMessage({ type: 'tabs', tabs });
}

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'mixer') return;
  ports.add(port);
  port.onDisconnect.addListener(() => ports.delete(port));
  port.onMessage.addListener(async (msg) => {
    if (msg.type === 'list') pushTabs();
    if (msg.type === 'capture') {
      try {
        const streamId = await chrome.tabCapture.getMediaStreamId({
          targetTabId: msg.tabId,
          consumerTabId: port.sender.tab.id,
        });
        port.postMessage({ type: 'stream', tabId: msg.tabId, streamId });
      } catch (e) {
        port.postMessage({ type: 'error', tabId: msg.tabId, message: String(e?.message ?? e) });
      }
    }
  });
  pushTabs();
});

// The one-click path: clicking the toolbar icon on a music tab is what Chrome counts as "invoked", so capture right here.
chrome.action.onClicked.addListener(async (tab) => {
  const mixer = [...ports].pop(); // the most recently opened mixer page
  if (!mixer) {
    chrome.action.setBadgeText({ tabId: tab.id, text: '?' });
    return;
  }
  try {
    const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id, consumerTabId: mixer.sender.tab.id });
    mixer.postMessage({ type: 'stream', tabId: tab.id, streamId, invoked: true });
    chrome.tabs.update(mixer.sender.tab.id, { active: true });
    chrome.windows.update(mixer.sender.tab.windowId, { focused: true });
  } catch (e) {
    mixer.postMessage({ type: 'error', tabId: tab.id, message: String(e?.message ?? e) });
  }
});

// A tab started or stopped making sound, changed title, or closed: tell the page.
chrome.tabs.onUpdated.addListener((_id, change) => {
  if ('audible' in change || 'title' in change || 'url' in change) pushTabs();
});
chrome.tabs.onRemoved.addListener(pushTabs);
