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
          queryInfo: { active: boolean; currentWindow: boolean },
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
    tabs.query({ active: true, currentWindow: true }, (results) => {
      const url = results?.[0]?.url ?? null;
      resolve(url);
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
    tabs.query({ active: true, currentWindow: true }, (results) => {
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
