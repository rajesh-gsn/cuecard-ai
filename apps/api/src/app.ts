import { existsSync } from 'node:fs';
import path from 'node:path';
import {
  AnalyzeRequestSchema,
  AskRequestSchema,
  DispatchRequestSchema,
  extractYouTubeVideoId,
  type CueTimeline,
} from '@cuecard/shared';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { Billing } from './billing/entitlements.js';
import { FileDocStore, FirestoreDocStore, MemoryDocStore, type DocStore } from './billing/docStore.js';
import { billingApplies, checkCanProcess, checkSponsored, registerBillingRoutes } from './billing/routes.js';
import { TimelineCache } from './cache/timelineCache.js';
import type { AppConfig } from './config.js';
import { dispatchTimelineAction } from './mcp/dispatch.js';
import { askCueCard } from './providers/ask.js';
import { DEMO_PRESETS, isDemoPresetVideoId, runDemoExtractor } from './providers/demo.js';
import { runLiveGeminiExtractor, runSummaryFirstGeminiExtractor } from './providers/gemini.js';
import { verifyTravelCards } from './providers/places.js';

function makeDocStore(config: AppConfig): DocStore {
  if (config.billing.store === 'firestore') return new FirestoreDocStore();
  return new FileDocStore(path.join(config.cacheDir, 'billing.json'));
}

export interface AppDeps {
  /** Override the billing document store (tests use an in-memory one). */
  docStore?: DocStore;
}

export function createApp(config: AppConfig, deps: AppDeps = {}) {
  const app = new Hono();
  const docStore = deps.docStore ?? makeDocStore(config);
  const billing = new Billing(docStore, config.billing);
  // Sponsored results are shared by every user, so in production they must outlive the container.
  const cache = new TimelineCache(
    config.cacheDir,
    config.billing.store === 'firestore' ? docStore : undefined,
  );

  if (config.billing.enabled && config.billing.store === 'file' && process.env.NODE_ENV === 'production') {
    console.warn('[cuecard-api] BILLING_ENABLED with a file store in production: purchases will not survive restarts. Set BILLING_STORE=firestore.');
  }

  app.use('*', cors());
  registerBillingRoutes(app, config, billing);

  app.get('/health', (c) => {
    return c.json({
      ok: true,
      service: 'cuecard-api',
      effectiveMode: config.effectiveMode,
      hasGeminiKey: config.hasGeminiKey,
      hasMapsKey: config.hasMapsKey,
      billingEnabled: config.billing.enabled,
    });
  });

  // Digital Asset Links: lets the Android app (a Trusted Web Activity) hide the browser bar.
  // ANDROID_SHA256_FINGERPRINTS = comma-separated SHA-256 signing-cert fingerprints (public values).
  app.get('/.well-known/assetlinks.json', (c) => {
    const fingerprints = (process.env.ANDROID_SHA256_FINGERPRINTS ?? '')
      .split(',')
      .map((f) => f.trim().toUpperCase())
      .filter(Boolean);
    return c.json(
      fingerprints.length
        ? [
            {
              relation: ['delegate_permission/common.handle_all_urls'],
              target: {
                namespace: 'android_app',
                package_name: 'ai.cuecard.app',
                sha256_cert_fingerprints: fingerprints,
              },
            },
          ]
        : [],
    );
  });

  app.get('/api/demos', (c) => {
    return c.json({
      mode: config.effectiveMode,
      presets: DEMO_PRESETS,
    });
  });

  app.post('/api/analyze', async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsedReq = AnalyzeRequestSchema.safeParse(body);
    if (!parsedReq.success) {
      return c.json({ error: 'Invalid request body. Expected { url: string }.' }, 400);
    }

    const videoId = extractYouTubeVideoId(parsedReq.data.url);
    if (!videoId) {
      return c.json(
        { error: 'Could not recognize a valid YouTube URL or 11-character video ID.' },
        400,
      );
    }

    const started = performance.now();
    const isLive = config.effectiveMode === 'live' && !isDemoPresetVideoId(videoId);
    // Windowed analysis (live only): snap to 10s so nearby Sync clicks share a cache entry.
    const windowStart =
      isLive && parsedReq.data.startSec !== undefined
        ? Math.floor(parsedReq.data.startSec / 10) * 10
        : undefined;
    const analysisWindow =
      windowStart !== undefined
        ? { startSec: windowStart, endSec: windowStart + (parsedReq.data.windowSec ?? 120) }
        : undefined;
    const cacheKey =
      windowStart !== undefined ? TimelineCache.windowKey(videoId, windowStart) : videoId;
    // On sponsored videos clients can't force Gemini runs: refresh and the deep pass would let
    // anyone spend the sponsor's money. Processed results are served from the shared cache.
    const sponsoredVideo = billingApplies(billing, videoId);
    const forceRefresh = sponsoredVideo ? false : parsedReq.data.forceRefresh;
    const wantDeepScan = sponsoredVideo ? false : parsedReq.data.deepScan === true;
    const windowKey = windowStart !== undefined ? `w${windowStart}` : 'full';

    // 1) Already processed (by anyone) => free for everyone.
    if (!forceRefresh) {
      const cached = await cache.get(cacheKey);
      const staleDemoCache =
        cached?.mode === 'demo' &&
        config.effectiveMode === 'live' &&
        !isDemoPresetVideoId(videoId);
      // Windowed deep pass = video summary of the slice, so only a transcript result needs upgrading.
      const needsDeepUpgrade =
        wantDeepScan &&
        (analysisWindow
          ? cached?.analysisMethod === 'transcript'
          : cached?.analysisMethod === 'transcript' || cached?.analysisMethod === 'summary');

      if (cached && !staleDemoCache && !needsDeepUpgrade) {
        return c.json({
          ...cached,
          cacheHit: true,
          latencyMs: Math.max(1, Math.round(performance.now() - started)),
        });
      }
    }

    // 2) Needs processing => someone must have sponsored this video, with capacity left.
    const denied = await checkCanProcess(c, billing, videoId, windowKey);
    if (denied) return denied;

    let timeline: CueTimeline;
    let shouldCache = true;
    if (isLive) {
      try {
        timeline =
          wantDeepScan && !analysisWindow
            ? await runLiveGeminiExtractor(videoId, config)
            : await runSummaryFirstGeminiExtractor(videoId, config, analysisWindow, {
                preferVideo: wantDeepScan,
              });
        timeline.cards = await verifyTravelCards(timeline.cards, config);
      } catch (err) {
        // Resilient fallback to demo synthesis if a live API call fails, without poisoning the cache
        const reason = err instanceof Error ? err.message : 'Live provider fallback';
        console.warn('[cuecard-api] Live extractor failed, falling back to demo:', reason);
        timeline = await runDemoExtractor(videoId);
        timeline.cards = await verifyTravelCards(timeline.cards, config);
        timeline.fallbackReason = reason;
        shouldCache = false;
      }
    } else {
      timeline = await runDemoExtractor(videoId);
    }

    if (shouldCache) {
      await cache.set(timeline, cacheKey);
      if (sponsoredVideo) {
        await billing.addWindow(videoId, windowKey);
      }
    }
    return c.json(timeline);
  });

  app.post('/api/dispatch', async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsedReq = DispatchRequestSchema.safeParse(body);
    if (!parsedReq.success) {
      return c.json({ error: 'Invalid dispatch request.' }, 400);
    }

    const notSponsored = await checkSponsored(c, billing, parsedReq.data.videoId);
    if (notSponsored) return notSponsored;

    let timeline = await cache.get(parsedReq.data.videoId);
    if (!timeline) {
      timeline = await runDemoExtractor(parsedReq.data.videoId);
      await cache.set(timeline);
    }

    const result = dispatchTimelineAction(timeline, parsedReq.data);
    return c.json(result);
  });

  app.post('/api/ask', async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsedReq = AskRequestSchema.safeParse(body);
    if (!parsedReq.success) {
      return c.json({ error: 'Invalid ask request. Expected { videoId, question }.' }, 400);
    }

    const notSponsored = await checkSponsored(c, billing, parsedReq.data.videoId);
    if (notSponsored) return notSponsored;

    let timeline = await cache.get(parsedReq.data.videoId);
    if (!timeline) {
      timeline = await runDemoExtractor(parsedReq.data.videoId);
      await cache.set(timeline);
    }

    const answer = await askCueCard(timeline, parsedReq.data.question, config);
    return c.json(answer);
  });

  // Serve built 380px Web & Mobile PWA UI in production/Cloud Run when apps/ui/dist exists
  const uiDistCandidates = [
    path.resolve(process.cwd(), 'apps/ui/dist'),
    path.resolve(process.cwd(), '../ui/dist'),
  ];
  const uiDistDir = uiDistCandidates.find((dir) => existsSync(path.join(dir, 'index.html')));

  if (uiDistDir) {
    const uiRelRoot = path.relative(process.cwd(), uiDistDir) || '.';
    app.use('/*', serveStatic({ root: uiRelRoot }));
    app.get('/*', serveStatic({ root: uiRelRoot, path: 'index.html' }));
  } else {
    app.get('/', (c) => {
      return c.json({
        ok: true,
        service: 'cuecard-api',
        effectiveMode: config.effectiveMode,
        endpoints: ['/health', '/api/demos', '/api/analyze', '/api/ask', '/api/dispatch'],
      });
    });
  }

  return app;
}
