export interface PlayerSyncState {
  isExtension: boolean;
  activeTabUrl?: string;
  currentSec: number;
}

declare global {
  interface Window {
    chrome?: {
      tabs?: {
        query: (
          queryInfo: { active: boolean; currentWindow?: boolean; lastFocusedWindow?: boolean },
          callback: (tabs: Array<{ id?: number; url?: string }>) => void,
        ) => void;
        sendMessage: (tabId: number, message: unknown, callback?: (response: unknown) => void) => void;
      };
      runtime?: {
        onMessage?: {
          addListener: (fn: (msg: unknown) => void) => void;
          removeListener: (fn: (msg: unknown) => void) => void;
        };
      };
    };
  }
}

export function isInPageDrawer(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('mode') === 'inpage';
}

export function isChromeSidePanel(): boolean {
  return Boolean(
    typeof window !== 'undefined' &&
      !isInPageDrawer() &&
      window.chrome?.tabs &&
      window.location.protocol === 'chrome-extension:',
  );
}

export function isYouTubeHostAttached(): boolean {
  return isChromeSidePanel() || isInPageDrawer();
}

export function getActiveYouTubeTabUrl(): Promise<string | null> {
  return new Promise((resolve) => {
    if (isInPageDrawer()) {
      const fromQuery = new URLSearchParams(window.location.search).get('url');
      resolve(fromQuery);
      return;
    }

    const tabs = window.chrome?.tabs;
    if (!tabs) {
      resolve(null);
      return;
    }
    tabs.query({ active: true, lastFocusedWindow: true }, (results) => {
      const url = results?.[0]?.url ?? null;
      resolve(url);
    });
  });
}

export interface HostVideoState {
  url: string;
  seconds: number;
}

/**
 * Asks the YouTube tab (via its content script) for the current video URL and playhead.
 * Resolves null when the active tab is not a YouTube video or the page isn't reachable.
 */
export function getHostVideoState(): Promise<HostVideoState | null> {
  const isYouTube = (u?: string) => Boolean(u && /youtube\.com\/(?:watch|shorts|live)/i.test(u));

  if (isInPageDrawer()) {
    return new Promise((resolve) => {
      const timer = window.setTimeout(() => {
        window.removeEventListener('message', onMsg);
        resolve(null);
      }, 1500);
      const onMsg = (event: MessageEvent) => {
        if (event.source !== window.parent) return;
        const msg = event.data as { type?: string; url?: string; seconds?: number } | null;
        if (msg?.type !== 'CUECARD_STATE') return;
        window.clearTimeout(timer);
        window.removeEventListener('message', onMsg);
        resolve(isYouTube(msg.url) ? { url: msg.url as string, seconds: msg.seconds ?? 0 } : null);
      };
      window.addEventListener('message', onMsg);
      window.parent.postMessage({ type: 'CUECARD_GET_STATE' }, '*');
    });
  }

  return new Promise((resolve) => {
    const tabs = window.chrome?.tabs;
    if (!tabs) {
      resolve(null);
      return;
    }
    tabs.query({ active: true, lastFocusedWindow: true }, (results) => {
      const tab = results?.[0];
      if (!tab?.id || !isYouTube(tab.url)) {
        resolve(null);
        return;
      }
      const tabUrl = tab.url as string;
      tabs.sendMessage(tab.id, { type: 'CUECARD_GET_STATE' }, (response) => {
        const r = response as { url?: string; seconds?: number } | undefined;
        // Content script missing (tab opened before install) → still sync the URL, from 0:00.
        resolve({ url: r?.url ?? tabUrl, seconds: r?.seconds ?? 0 });
      });
    });
  });
}

export function seekYouTubeHost(seconds: number): Promise<boolean> {
  if (isInPageDrawer()) {
    window.parent.postMessage({ type: 'CUECARD_SEEK', seconds }, '*');
    return Promise.resolve(true);
  }

  return new Promise((resolve) => {
    const tabs = window.chrome?.tabs;
    if (!tabs) {
      resolve(false);
      return;
    }
    tabs.query({ active: true, lastFocusedWindow: true }, (results) => {
      const tabId = results?.[0]?.id;
      if (!tabId) {
        resolve(false);
        return;
      }
      tabs.sendMessage(tabId, { type: 'CUECARD_SEEK', seconds }, () => {
        resolve(true);
      });
    });
  });
}

export function closeInPageDrawer(): void {
  if (isInPageDrawer()) {
    window.parent.postMessage({ type: 'CUECARD_CLOSE_INPAGE' }, '*');
  }
}

export function subscribeHostPlayerEvents(
  onTime: (seconds: number, url?: string) => void,
  onVideoChanged?: (url: string) => void,
): () => void {
  if (isInPageDrawer()) {
    const onWindowMessage = (event: MessageEvent) => {
      if (event.source !== window.parent) return;
      const msg = event.data as { type?: string; seconds?: number; url?: string } | null;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'YOUTUBE_TIME_UPDATE' && typeof msg.seconds === 'number') {
        onTime(msg.seconds, msg.url);
      } else if (msg.type === 'YOUTUBE_VIDEO_CHANGED' && typeof msg.url === 'string' && onVideoChanged) {
        onVideoChanged(msg.url);
      }
    };
    window.addEventListener('message', onWindowMessage);
    return () => window.removeEventListener('message', onWindowMessage);
  }

  const onMessage = window.chrome?.runtime?.onMessage;
  if (!onMessage) return () => {};
  const handler = (raw: unknown) => {
    if (!raw || typeof raw !== 'object') return;
    const msg = raw as { type?: string; seconds?: number; url?: string };
    if (msg.type === 'YOUTUBE_TIME_UPDATE' && typeof msg.seconds === 'number') {
      onTime(msg.seconds, msg.url);
    } else if (msg.type === 'YOUTUBE_VIDEO_CHANGED' && typeof msg.url === 'string' && onVideoChanged) {
      onVideoChanged(msg.url);
    }
  };
  onMessage.addListener(handler);
  return () => onMessage.removeListener(handler);
}

/**
 * Extracts a shared YouTube URL from Web Share Target / iOS Shortcut query params (?url=, ?text=, ?v=).
 */
export function readIncomingShareUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const direct = params.get('url') ?? params.get('v');
  if (direct) return direct;

  const text = params.get('text') ?? '';
  const match = text.match(/https?:\/\/(?:www\.|m\.)?(?:youtube\.com|youtu\.be)\S+/i);
  return match ? match[0] : null;
}
