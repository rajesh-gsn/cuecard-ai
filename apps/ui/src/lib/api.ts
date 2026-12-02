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
  /** True when videos need a sponsorship; then refresh/deep-pass are server-side disabled. */
  billingEnabled?: boolean;
}

const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, '') ?? '';

// Extension pages have no same-origin API, so default to the deployed Cloud Run service.
const EXTENSION_API_BASE = 'https://cuecard-api-948023159186.asia-south1.run.app';

export interface PaymentRequiredInfo {
  error: string;
  code: 'payment_required' | 'window_cap';
  videoId: string;
  priceInr: number;
  maxWindows: number;
}

/** Thrown when the server answers 402: nobody has sponsored the video yet (or its sponsored stretches are used up). */
export class PaymentRequiredError extends Error {
  constructor(readonly info: PaymentRequiredInfo) {
    super(info.error);
    this.name = 'PaymentRequiredError';
  }
}

export interface BillingQuote {
  videoId: string;
  title?: string;
  durationSec?: number;
  free: boolean;
  status: 'active' | 'none' | 'capped';
  priceInr: number;
  maxWindows: number;
}

function apiHeaders(): Record<string, string> {
  return { 'Content-Type': 'application/json' };
}

export async function fetchQuote(videoId: string): Promise<BillingQuote | null> {
  try {
    const res = await fetch(urlFor(`/api/billing/quote?videoId=${encodeURIComponent(videoId)}`));
    return res.ok ? ((await res.json()) as BillingQuote) : null;
  } catch {
    return null;
  }
}

/** Hosted checkout page; opened in a normal browser tab (extension pages can't load checkout.js). */
export function checkoutUrl(videoId: string): string {
  const base = urlFor('/pay');
  const abs = /^https?:/i.test(base) ? base : `${window.location.origin}${base}`;
  return `${abs}#v=${encodeURIComponent(videoId)}`;
}

function urlFor(path: string): string {
  if (!API_BASE && typeof window !== 'undefined' && window.location.protocol === 'chrome-extension:') {
    return `${EXTENSION_API_BASE}${path}`;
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

export interface AnalyzeWindowOptions {
  startSec: number;
  windowSec?: number;
}

export async function analyzeVideo(
  url: string,
  forceRefresh = false,
  deepScan = false,
  window?: AnalyzeWindowOptions,
): Promise<CueTimeline> {
  try {
    const res = await fetch(urlFor('/api/analyze'), {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({
        url,
        forceRefresh,
        deepScan,
        ...(window ? { startSec: window.startSec, windowSec: window.windowSec ?? 120 } : {}),
      }),
    });
    const data = (await res.json()) as CueTimeline & { error?: string };
    if (res.status === 402) throw new PaymentRequiredError(data as unknown as PaymentRequiredInfo);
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
      headers: apiHeaders(),
      body: JSON.stringify({ videoId, target, cardIds, provider }),
    });
    const data = (await res.json()) as DispatchResult & { error?: string };
    if (res.status === 402) throw new PaymentRequiredError(data as unknown as PaymentRequiredInfo);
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
      headers: apiHeaders(),
      body: JSON.stringify({ videoId, question }),
    });
    const data = (await res.json()) as AskResponse & { error?: string };
    if (res.status === 402) throw new PaymentRequiredError(data as unknown as PaymentRequiredInfo);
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
