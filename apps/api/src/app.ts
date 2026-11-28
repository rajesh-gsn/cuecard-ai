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
import { TimelineCache } from './cache/timelineCache.js';
import type { AppConfig } from './config.js';
import { dispatchTimelineAction } from './mcp/dispatch.js';
import { askCueCard } from './providers/ask.js';
import { DEMO_PRESETS, isDemoPresetVideoId, runDemoExtractor } from './providers/demo.js';
import { runLiveGeminiExtractor, runSummaryFirstGeminiExtractor } from './providers/gemini.js';
import { verifyTravelCards } from './providers/places.js';

export function createApp(config: AppConfig) {
  const app = new Hono();
  const cache = new TimelineCache(config.cacheDir);

  app.use('*', cors());

  app.get('/health', (c) => {
    return c.json({
      ok: true,
      service: 'cuecard-api',
      effectiveMode: config.effectiveMode,
      hasGeminiKey: config.hasGeminiKey,
      hasMapsKey: config.hasMapsKey,
    });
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
    const wantDeepScan = parsedReq.data.deepScan === true;

    if (!parsedReq.data.forceRefresh) {
      const cached = await cache.get(videoId);
      const staleDemoCache =
        cached?.mode === 'demo' &&
        config.effectiveMode === 'live' &&
        !isDemoPresetVideoId(videoId);
      const needsDeepUpgrade =
        wantDeepScan &&
        (cached?.analysisMethod === 'transcript' || cached?.analysisMethod === 'summary');

      if (cached && !staleDemoCache && !needsDeepUpgrade) {
        return c.json({
          ...cached,
          cacheHit: true,
          latencyMs: Math.max(1, Math.round(performance.now() - started)),
        });
      }
    }

    let timeline: CueTimeline;
    let shouldCache = true;
    if (config.effectiveMode === 'live' && !isDemoPresetVideoId(videoId)) {
      try {
        timeline = wantDeepScan
          ? await runLiveGeminiExtractor(videoId, config)
          : await runSummaryFirstGeminiExtractor(videoId, config);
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
      await cache.set(timeline);
    }
    return c.json(timeline);
  });

  app.post('/api/dispatch', async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsedReq = DispatchRequestSchema.safeParse(body);
    if (!parsedReq.success) {
      return c.json({ error: 'Invalid dispatch request.' }, 400);
    }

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
