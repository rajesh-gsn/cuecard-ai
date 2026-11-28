import type {
  AskResponse,
  CueTimeline,
  DispatchResult,
  DispatchTarget,
  QuickCommerceProviderType,
} from '@cuecard/shared';
import { STANDALONE_PRESETS, standaloneAnalyze, standaloneAsk, standaloneDispatch } from './standaloneFallback.js';

export interface DemoPreset {
  id: string;
  label: string;
  badge: string;
  videoId: string;
  url: string;
  description: string;
}

export interface ApiHealth {
  ok: boolean;
  effectiveMode: 'demo' | 'live' | 'standalone';
  hasGeminiKey: boolean;
  hasMapsKey: boolean;
}

const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, '') ?? '';

function urlFor(path: string): string {
  if (!API_BASE && typeof window !== 'undefined' && window.location.protocol === 'chrome-extension:') {
    return `http://localhost:8787${path}`;
  }
  return `${API_BASE}${path}`;
}

export async function fetchHealth(): Promise<ApiHealth> {
  try {
    const res = await fetch(urlFor('/health'));
    if (!res.ok) throw new Error(`Health check failed (${res.status})`);
    return (await res.json()) as ApiHealth;
  } catch {
    return {
      ok: true,
      effectiveMode: 'standalone',
      hasGeminiKey: false,
      hasMapsKey: false,
    };
  }
}

export async function fetchDemos(): Promise<{ mode: 'demo' | 'live' | 'standalone'; presets: DemoPreset[] }> {
  try {
    const res = await fetch(urlFor('/api/demos'));
    if (!res.ok) throw new Error(`Failed to fetch presets (${res.status})`);
    return (await res.json()) as { mode: 'demo' | 'live'; presets: DemoPreset[] };
  } catch {
    return { mode: 'standalone', presets: STANDALONE_PRESETS };
  }
}

export async function analyzeVideo(
  url: string,
  forceRefresh = false,
  deepScan = false,
): Promise<CueTimeline> {
  try {
    const res = await fetch(urlFor('/api/analyze'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, forceRefresh, deepScan }),
    });
    const data = (await res.json()) as CueTimeline & { error?: string };
    if (!res.ok) {
      throw new Error(data.error ?? `Analyze failed (${res.status})`);
    }
    return data;
  } catch (err) {
    // Only fall back on network errors (e.g. standalone Chrome extension when API isn't running)
    if (err instanceof TypeError) {
      return standaloneAnalyze(url);
    }
    throw err;
  }
}

export async function dispatchAction(
  videoId: string,
  target: DispatchTarget,
  cardIds?: string[],
  provider?: QuickCommerceProviderType,
): Promise<DispatchResult> {
  try {
    const res = await fetch(urlFor('/api/dispatch'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ videoId, target, cardIds, provider }),
    });
    const data = (await res.json()) as DispatchResult & { error?: string };
    if (!res.ok) {
      throw new Error(data.error ?? `Dispatch failed (${res.status})`);
    }
    return data;
  } catch (err) {
    if (err instanceof TypeError) {
      return standaloneDispatch(videoId, target, provider);
    }
    throw err;
  }
}

export async function askVideo(videoId: string, question: string): Promise<AskResponse> {
  try {
    const res = await fetch(urlFor('/api/ask'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ videoId, question }),
    });
    const data = (await res.json()) as AskResponse & { error?: string };
    if (!res.ok) {
      throw new Error(data.error ?? `Ask failed (${res.status})`);
    }
    return data;
  } catch (err) {
    if (err instanceof TypeError) {
      return standaloneAsk(videoId, question);
    }
    throw err;
  }
}
