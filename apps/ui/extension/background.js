chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((err) => console.error('[cuecard-bg]', err));

chrome.tabs.onUpdated.addListener((_tabId, changeInfo, tab) => {
  if (!changeInfo.url || !tab.active) return;
  if (/https:\/\/(?:www|m)\.youtube\.com\/(?:watch|shorts)/i.test(changeInfo.url)) {
    chrome.runtime
      .sendMessage({
        type: 'YOUTUBE_VIDEO_CHANGED',
        url: changeInfo.url,
      })
      .catch(() => {});
  }
});
