(() => {
  let boundVideo = null;
  let lastUrl = window.location.href;
  let drawerOpen = false;
  let iframeEl = null;
  let pillBtn = null;
  let drawerEl = null;

  function isWatchLikePage(url) {
    return /youtube\.com\/(?:watch|shorts)/i.test(url);
  }

  function postToInPageIframe(payload) {
    if (iframeEl && iframeEl.contentWindow) {
      iframeEl.contentWindow.postMessage(payload, '*');
    }
  }

  function mountInPageUI() {
    if (document.getElementById('cuecard-inpage-host')) {
      if (pillBtn) {
        pillBtn.style.display = isWatchLikePage(window.location.href) ? 'inline-flex' : 'none';
      }
      return;
    }

    const host = document.createElement('div');
    host.id = 'cuecard-inpage-host';
    const shadow = host.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = `
      .cc-pill {
        position: fixed;
        top: 66px;
        right: 18px;
        z-index: 2147483640;
        display: inline-flex;
        align-items: center;
        gap: 7px;
        padding: 7px 14px;
        border-radius: 9999px;
        border: 1px solid rgba(148, 163, 184, 0.35);
        background: rgba(241, 245, 249, 0.94);
        color: #0f172a;
        font: 600 13px/1 Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.25);
        cursor: pointer;
        backdrop-filter: blur(10px);
        transition: transform 0.15s ease, box-shadow 0.15s ease;
      }
      .cc-pill:hover {
        transform: translateY(-1px);
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.32);
      }
      .cc-drawer {
        position: fixed;
        top: 56px;
        right: 12px;
        width: 388px;
        height: calc(100vh - 70px);
        z-index: 2147483645;
        border-radius: 16px;
        overflow: hidden;
        border: 1px solid rgba(56, 189, 248, 0.35);
        background: #0b1120;
        box-shadow: 0 20px 50px rgba(0, 0, 0, 0.55);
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
    pillBtn.style.display = isWatchLikePage(window.location.href) ? 'inline-flex' : 'none';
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

    drawerEl.appendChild(iframeEl);
    shadow.appendChild(style);
    shadow.appendChild(pillBtn);
    shadow.appendChild(drawerEl);
    document.documentElement.appendChild(host);

    pillBtn.addEventListener('click', () => {
      setDrawerOpen(!drawerOpen);
    });
  }

  function setDrawerOpen(nextOpen) {
    drawerOpen = nextOpen;
    if (!drawerEl || !pillBtn || !iframeEl) return;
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
      pillBtn.style.display = 'none';
    } else {
      drawerEl.classList.remove('open');
      pillBtn.style.display = isWatchLikePage(window.location.href) ? 'inline-flex' : 'none';
    }
  }

  function emitVideoChanged() {
    if (pillBtn && !drawerOpen) {
      pillBtn.style.display = isWatchLikePage(window.location.href) ? 'inline-flex' : 'none';
    }
    if (window.location.href === lastUrl) return;
    lastUrl = window.location.href;
    chrome.runtime
      .sendMessage({
        type: 'YOUTUBE_VIDEO_CHANGED',
        url: lastUrl,
      })
      .catch(() => {});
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
      chrome.runtime.sendMessage(payload).catch(() => {});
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
    } else if (msg.type === 'CUECARD_CLOSE_INPAGE') {
      setDrawerOpen(false);
    }
  });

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

  window.addEventListener('yt-navigate-finish', () => {
    mountInPageUI();
    emitVideoChanged();
    bindVideoElement();
  });
  window.addEventListener('popstate', () => {
    mountInPageUI();
    emitVideoChanged();
    bindVideoElement();
  });

  mountInPageUI();
  bindVideoElement();
  const observer = new MutationObserver(() => {
    mountInPageUI();
    emitVideoChanged();
    bindVideoElement();
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
})();
