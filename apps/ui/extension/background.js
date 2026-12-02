const YT_WATCH = /^https:\/\/(?:www|m)\.youtube\.com\/(?:watch|shorts|live)/i;

// The side panel is only available on YouTube video pages; everywhere else the toolbar icon is inert.
chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((err) => console.error('[cuecard-bg]', err));

async function gateSidePanel(tabId, url) {
  if (typeof tabId !== 'number') return;
  const enabled = YT_WATCH.test(url ?? '');
  try {
    await chrome.sidePanel.setOptions({ tabId, path: 'index.html', enabled });
  } catch (err) {
    console.error('[cuecard-bg]', err);
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  // Disable globally, then enable per YouTube tab below.
  await chrome.sidePanel.setOptions({ enabled: false }).catch(() => {});
  const tabs = await chrome.tabs.query({});
  tabs.forEach((t) => void gateSidePanel(t.id, t.url));
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.url || changeInfo.status === 'complete') {
    void gateSidePanel(tabId, changeInfo.url ?? tab.url);
  }
  if (changeInfo.url && tab.active && YT_WATCH.test(changeInfo.url)) {
    chrome.runtime
      .sendMessage({ type: 'YOUTUBE_VIDEO_CHANGED', url: changeInfo.url })
      .catch(() => {});
  }
});

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  if (tab) void gateSidePanel(tabId, tab.url);
});
