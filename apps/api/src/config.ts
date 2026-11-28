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
    hasGeminiKey,
    hasMapsKey,
    effectiveMode,
  };
}
