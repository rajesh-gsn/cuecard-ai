import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { AskResponseSchema, CueTimelineSchema, DispatchResultSchema } from '@cuecard/shared';
import { createApp } from './app.js';
import type { AppConfig } from './config.js';
import { extractJsonFromGeminiText, parseSummaryBlock } from './providers/gemini.js';
import { parseYouTubeTimedTextXml } from './providers/transcript.js';

function makeTestConfig(cacheDir: string): AppConfig {
  return {
    port: 0,
    providerMode: 'demo',
    geminiApiKey: '',
    geminiModel: 'gemini-2.5-flash',
    googleMapsApiKey: '',
    cacheDir,
    hasGeminiKey: false,
    hasMapsKey: false,
    effectiveMode: 'demo',
    billing: {
      enabled: false,
      priceInr: 20,
      unlockDays: 7,
      maxWindows: 30,
      razorpayKeyId: '',
      razorpayKeySecret: '',
      razorpayWebhookSecret: '',
      store: 'memory',
    },
  };
}

test('API health, analyze, cache hit, and all 3 MCP dispatch targets work in zero-key demo mode', async () => {
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'cuecard-cache-'));
  try {
    const app = createApp(makeTestConfig(tmpDir));

    const healthRes = await app.request('/health');
    assert.equal(healthRes.status, 200);
    const health = (await healthRes.json()) as { ok: boolean; effectiveMode: string };
    assert.equal(health.ok, true);
    assert.equal(health.effectiveMode, 'demo');

    const firstAnalyze = await app.request('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'https://www.youtube.com/watch?v=blrFood2026' }),
    });
    assert.equal(firstAnalyze.status, 200);
    const firstTimeline = CueTimelineSchema.parse(await firstAnalyze.json());
    assert.equal(firstTimeline.cacheHit, false);
    assert.equal(firstTimeline.cards.length, 5);

    const secondAnalyze = await app.request('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'https://youtu.be/blrFood2026' }),
    });
    assert.equal(secondAnalyze.status, 200);
    const cachedTimeline = CueTimelineSchema.parse(await secondAnalyze.json());
    assert.equal(cachedTimeline.cacheHit, true);
    assert.ok(cachedTimeline.latencyMs < 100);

    for (const target of ['maps_route', 'grocery_tasks', 'calendar_ics', 'commerce_cart'] as const) {
      const dispatchRes = await app.request('/api/dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          videoId: 'blrFood2026',
          target,
          ...(target === 'commerce_cart' ? { provider: 'blinkit' } : {}),
        }),
      });
      assert.equal(dispatchRes.status, 200);
      const parsed = DispatchResultSchema.parse(await dispatchRes.json());
      assert.equal(parsed.target, target);
      assert.ok(parsed.content.length > 20);
    }

    const askRes = await app.request('/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ videoId: 'blrFood2026', question: 'Which cafes are open now?' }),
    });
    assert.equal(askRes.status, 200);
    const askParsed = AskResponseSchema.parse(await askRes.json());
    assert.match(askParsed.answer, /Mavalli Tiffin Rooms/i);
    assert.ok(askParsed.citations.length >= 1);
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
});

test('extractJsonFromGeminiText parses fenced markdown JSON cleanly', () => {
  const parsed = extractJsonFromGeminiText('Here is the result:\n```json\n{"videoTitle":"Demo","cards":[]}\n```') as {
    videoTitle: string;
  };
  assert.equal(parsed.videoTitle, 'Demo');
});

test('parseYouTubeTimedTextXml parses format3 <p t> and legacy <text start> captions', () => {
  const f3 = parseYouTubeTimedTextXml(
    '<body><p t="163520" d="5000">Add 2 tbsp ghee &amp; chillies</p></body>',
  );
  assert.equal(f3.length, 1);
  assert.equal(f3[0].startSec, 163);
  assert.equal(f3[0].text, 'Add 2 tbsp ghee & chillies');

  const legacy = parseYouTubeTimedTextXml('<transcript><text start="12.8" dur="3.1">Hello</text></transcript>');
  assert.equal(legacy.length, 1);
  assert.equal(legacy[0].startSec, 12);
});

test('parseSummaryBlock extracts title, channel, duration, and summary body', () => {
  const parsed = parseSummaryBlock(
    'TITLE: Biryani Guide\nCHANNEL: Vismai Food\nDURATION_SEC: 213\nSUMMARY:\n- [00:24] Marinate chicken',
    'nf9tq7cNkTQ',
  );
  assert.equal(parsed.videoTitle, 'Biryani Guide');
  assert.equal(parsed.channelName, 'Vismai Food');
  assert.equal(parsed.durationSec, 213);
  assert.match(parsed.summary, /Marinate chicken/);
});
