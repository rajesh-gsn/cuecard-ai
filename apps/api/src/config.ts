import { existsSync } from 'node:fs';
import path from 'node:path';

export interface AppConfig {
  port: number;
  providerMode: 'auto' | 'demo' | 'live';
  geminiApiKey: string;
  geminiModel: string;
  googleMapsApiKey: string;
  cacheDir: string;
  hasGeminiKey: boolean;
  hasMapsKey: boolean;
  effectiveMode: 'demo' | 'live';
  billing: BillingConfig;
}

export interface BillingConfig {
  /** When false (default) nothing is gated, so local dev and demos stay open. */
  enabled: boolean;
  /** Flat price of one sponsorship. */
  priceInr: number;
  /** Two-minute stretches one sponsorship pays for (shared by everyone watching that video). */
  maxWindows: number;
  razorpayKeyId: string;
  razorpayKeySecret: string;
  razorpayWebhookSecret: string;
  /** 'memory' (tests), 'file' (local dev) or 'firestore' (Cloud Run). */
  store: 'memory' | 'file' | 'firestore';
}

function positiveNumber(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function loadConfig(): AppConfig {
  // Load .env from repo root or app dir when running locally (Node 24 built-in)
  if (typeof process.loadEnvFile === 'function') {
    for (const candidate of [
      path.resolve(process.cwd(), '.env'),
      path.resolve(process.cwd(), '../../.env'),
    ]) {
      if (existsSync(candidate)) {
        try {
          process.loadEnvFile(candidate);
        } catch {
          // Ignore malformed optional .env
        }
      }
    }
  }

  const rawMode = (process.env.PROVIDER_MODE ?? 'auto').toLowerCase();
  const providerMode: AppConfig['providerMode'] =
    rawMode === 'demo' || rawMode === 'live' ? rawMode : 'auto';

  const geminiApiKey = (process.env.GEMINI_API_KEY ?? '').trim();
  const googleMapsApiKey = (process.env.GOOGLE_MAPS_API_KEY ?? '').trim();
  const hasGeminiKey = geminiApiKey.length > 0;
  const hasMapsKey = googleMapsApiKey.length > 0;

  const effectiveMode: 'demo' | 'live' =
    providerMode === 'demo'
      ? 'demo'
      : providerMode === 'live'
        ? hasGeminiKey
          ? 'live'
          : 'demo'
        : hasGeminiKey
          ? 'live'
          : 'demo';

  return {
    port: Number(process.env.PORT ?? 8787),
    providerMode,
    geminiApiKey,
    geminiModel: (process.env.GEMINI_MODEL ?? 'gemini-3.8-flash').trim(),
    googleMapsApiKey,
    cacheDir: (process.env.CACHE_DIR ?? '.cache/timelines').trim(),
    billing: {
      enabled: (process.env.BILLING_ENABLED ?? '').trim().toLowerCase() === 'true',
      priceInr: positiveNumber(process.env.PRICE_INR, 10),
      maxWindows: positiveNumber(process.env.MAX_WINDOWS, 30),
      razorpayKeyId: (process.env.RAZORPAY_KEY_ID ?? '').trim(),
      razorpayKeySecret: (process.env.RAZORPAY_KEY_SECRET ?? '').trim(),
      razorpayWebhookSecret: (process.env.RAZORPAY_WEBHOOK_SECRET ?? '').trim(),
      store: process.env.BILLING_STORE === 'firestore' ? 'firestore' : 'file',
    },
    hasGeminiKey,
    hasMapsKey,
    effectiveMode,
  };
}
