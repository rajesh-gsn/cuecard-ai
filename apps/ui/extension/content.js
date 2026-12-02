(() => {
  let boundVideo = null;
  let lastUrl = window.location.href;
  let drawerOpen = false;
  let iframeEl = null;
  let pillBtn = null;
  let drawerEl = null;
  let syncScheduled = false;

  function isWatchLikePage(url) {
    return /youtube\.com\/(?:watch|shorts|live)/i.test(url);
  }

  function hasValidExtensionContext() {
    try {
      return Boolean(typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id);
    } catch {
      return false;
    }
  }

  function safeRuntimeSendMessage(payload) {
    if (!hasValidExtensionContext()) return;
    try {
      const maybePromise = chrome.runtime.sendMessage(payload);
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => {});
      }
    } catch {
      // Ignore invalidated extension context after extension reload
    }
  }

  function postToInPageIframe(payload) {
    if (iframeEl && iframeEl.contentWindow) {
      iframeEl.contentWindow.postMessage(payload, '*');
    }
  }

  function updatePillVisibility() {
    if (!pillBtn) return;
    const shouldShow = !drawerOpen && isWatchLikePage(window.location.href);
    pillBtn.style.display = shouldShow ? 'inline-flex' : 'none';
  }

  function setDrawerOpen(nextOpen) {
    if (!drawerEl || !pillBtn || !iframeEl) return;

    if (nextOpen && !hasValidExtensionContext()) {
      const label = pillBtn.querySelector('span');
      if (label) label.textContent = 'Refresh tab for CueCard';
      return;
    }

    drawerOpen = nextOpen;
    if (drawerOpen) {
      const targetSrc = chrome.runtime.getURL(
        `index.html?mode=inpage&url=${encodeURIComponent(window.location.href)}`,
      );
      if (!iframeEl.src) {
        iframeEl.src = targetSrc;
      } else {
        postToInPageIframe({ type: 'YOUTUBE_VIDEO_CHANGED', url: window.location.href });
      }
      drawerEl.classList.add('open');
      drawerEl.style.display = 'block';
    } else {
      drawerEl.classList.remove('open');
      drawerEl.style.display = 'none';
    }
    updatePillVisibility();
  }

  function mountInPageUI() {
    const existing = document.getElementById('cuecard-inpage-host');
    if (existing) {
      updatePillVisibility();
      return;
    }

    const parent = document.body || document.documentElement;
    if (!parent) return;

    const host = document.createElement('div');
    host.id = 'cuecard-inpage-host';
    host.style.cssText = 'position:fixed;top:0;right:0;z-index:2147483647;pointer-events:none;';
    const shadow = host.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = `
      .cc-pill {
        position: fixed;
        top: 68px;
        right: 20px;
        z-index: 2147483647;
        pointer-events: auto;
        display: inline-flex;
        align-items: center;
        gap: 7px;
        padding: 8px 14px;
        border-radius: 9999px;
        border: 1px solid rgba(148, 163, 184, 0.4);
        background: rgba(248, 250, 252, 0.96);
        color: #0f172a;
        font: 600 13px/1 Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.28);
        cursor: pointer;
        backdrop-filter: blur(10px);
        transition: transform 0.15s ease, box-shadow 0.15s ease;
      }
      .cc-pill:hover {
        transform: translateY(-1px);
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.36);
      }
      .cc-drawer {
        position: fixed;
        top: 60px;
        right: 12px;
        width: 388px;
        height: min(760px, calc(100vh - 76px));
        z-index: 2147483647;
        pointer-events: auto;
        border-radius: 16px;
        overflow: hidden;
        border: 1px solid rgba(56, 189, 248, 0.45);
        background: #0b1120;
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65);
        display: none;
      }
      .cc-drawer.open {
        display: block;
      }
      .cc-frame {
        width: 100%;
        height: 100%;
        border: 0;
        display: block;
        background: #0b1120;
      }
    `;

    pillBtn = document.createElement('button');
    pillBtn.type = 'button';
    pillBtn.className = 'cc-pill';
    pillBtn.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
        <defs>
          <linearGradient id="ccPillGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#ef4444" />
            <stop offset="35%" stop-color="#f59e0b" />
            <stop offset="70%" stop-color="#10b981" />
            <stop offset="100%" stop-color="#3b82f6" />
          </linearGradient>
        </defs>
        <path fill="url(#ccPillGrad)" d="M12 2c.6 4.9 4.1 8.4 9 9-4.9.6-8.4 4.1-9 9-.6-4.9-4.1-8.4-9-9 4.9-.6 8.4-4.1 9-9Z"/>
      </svg>
      <span>Ask CueCard</span>
    `;

    drawerEl = document.createElement('div');
    drawerEl.className = 'cc-drawer';

    iframeEl = document.createElement('iframe');
    iframeEl.className = 'cc-frame';
    iframeEl.title = 'CueCard AI Side Panel';
    iframeEl.allow = 'clipboard-write';

    drawerEl.appendChild(iframeEl);
    shadow.appendChild(style);
    shadow.appendChild(pillBtn);
    shadow.appendChild(drawerEl);
    parent.appendChild(host);

    updatePillVisibility();

    pillBtn.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      setDrawerOpen(!drawerOpen);
    });
  }

  function emitVideoChanged() {
    updatePillVisibility();
    if (window.location.href === lastUrl) return;
    lastUrl = window.location.href;
    safeRuntimeSendMessage({
      type: 'YOUTUBE_VIDEO_CHANGED',
      url: lastUrl,
    });
    postToInPageIframe({ type: 'YOUTUBE_VIDEO_CHANGED', url: lastUrl });
  }

  function bindVideoElement() {
    const video = document.querySelector('video');
    if (!video || video === boundVideo) return;
    boundVideo = video;

    video.addEventListener('timeupdate', () => {
      const payload = {
        type: 'YOUTUBE_TIME_UPDATE',
        seconds: Math.floor(video.currentTime),
        url: window.location.href,
      };
      safeRuntimeSendMessage(payload);
      postToInPageIframe(payload);
    });
  }

  function seekVideo(seconds) {
    const video = document.querySelector('video');
    if (video) {
      video.currentTime = seconds;
      video.play().catch(() => {});
      return true;
    }
    return false;
  }

  window.addEventListener('message', (event) => {
    if (!iframeEl || event.source !== iframeEl.contentWindow) return;
    const msg = event.data;
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'CUECARD_SEEK' && typeof msg.seconds === 'number') {
      seekVideo(msg.seconds);
    } else if (msg.type === 'CUECARD_GET_STATE') {
      const video = document.querySelector('video');
      postToInPageIframe({
        type: 'CUECARD_STATE',
        url: window.location.href,
        seconds: video ? Math.floor(video.currentTime) : 0,
      });
    } else if (msg.type === 'CUECARD_CLOSE_INPAGE') {
      setDrawerOpen(false);
    }
  });

  if (hasValidExtensionContext()) {
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (!message || typeof message !== 'object') return;
      const video = document.querySelector('video');

      if (message.type === 'CUECARD_SEEK' && typeof message.seconds === 'number') {
        const ok = seekVideo(message.seconds);
        sendResponse({ ok, seconds: message.seconds });
        return;
      }

      if (message.type === 'CUECARD_GET_STATE') {
        sendResponse({
          url: window.location.href,
          seconds: video ? Math.floor(video.currentTime) : 0,
        });
      }
    });
  }

  function scheduleSync() {
    if (syncScheduled) return;
    syncScheduled = true;
    window.setTimeout(() => {
      syncScheduled = false;
      mountInPageUI();
      emitVideoChanged();
      bindVideoElement();
    }, 250);
  }

  window.addEventListener('yt-navigate-finish', scheduleSync);
  window.addEventListener('popstate', scheduleSync);

  mountInPageUI();
  bindVideoElement();

  const observer = new MutationObserver(scheduleSync);
  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
  } else {
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }
})();
