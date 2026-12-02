import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createApp } from './app.js';
import { MemoryDocStore } from './billing/docStore.js';
import { Billing } from './billing/entitlements.js';
import type { AppConfig } from './config.js';

const KEY_SECRET = 'test_key_secret';
const WEBHOOK_SECRET = 'test_webhook_secret';

async function billingConfig(maxWindows = 2): Promise<AppConfig> {
  // Fresh cache dir per test so one test's processed results can't hide another's paywall.
  const cacheDir = await mkdtemp(path.join(os.tmpdir(), 'cuecard-billing-'));
  return {
    port: 0,
    providerMode: 'demo',
    geminiApiKey: '',
    geminiModel: 'x',
    googleMapsApiKey: '',
    cacheDir,
    hasGeminiKey: false,
    hasMapsKey: false,
    effectiveMode: 'demo',
    billing: {
      enabled: true,
      priceInr: 10,
      maxWindows,
      razorpayKeyId: 'rzp_test_abc',
      razorpayKeySecret: KEY_SECRET,
      razorpayWebhookSecret: WEBHOOK_SECRET,
      store: 'memory',
    },
  };
}

const sign = (secret: string, payload: string) => createHmac('sha256', secret).update(payload).digest('hex');
const post = (app: ReturnType<typeof createApp>, p: string, body: unknown, headers: Record<string, string> = {}) =>
  app.request(p, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
const analyze = (app: ReturnType<typeof createApp>, videoId: string, extra: object = {}) =>
  post(app, '/api/analyze', { url: `https://youtu.be/${videoId}`, ...extra });

/** Stubs Razorpay's order API; any other outbound fetch (YouTube metadata) fails fast. */
function stubFetch(orderId: string) {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: unknown) => {
    if (String(input).startsWith('https://api.razorpay.com/v1/orders')) {
      return new Response(JSON.stringify({ id: orderId, amount: 1000, currency: 'INR' }), { status: 200 });
    }
    throw new Error('network disabled in test');
  }) as typeof fetch;
  return () => {
    globalThis.fetch = original;
  };
}

test('unsponsored videos are locked, demo presets are free, and billing off leaves everything open', async () => {
  const app = createApp(await billingConfig(), { docStore: new MemoryDocStore() });

  assert.equal((await analyze(app, 'blrFood2026')).status, 200);

  const locked = await analyze(app, 'lockedvid01');
  assert.equal(locked.status, 402);
  const body = (await locked.json()) as { code: string; priceInr: number; maxWindows: number };
  assert.equal(body.code, 'payment_required');
  assert.equal(body.priceInr, 10);
  assert.equal(body.maxWindows, 2);

  assert.equal((await post(app, '/api/ask', { videoId: 'lockedvid01', question: 'hi' })).status, 402);
  assert.equal((await post(app, '/api/dispatch', { videoId: 'lockedvid01', target: 'maps_route' })).status, 402);

  const off = await billingConfig();
  off.billing.enabled = false;
  const openApp = createApp(off, { docStore: new MemoryDocStore() });
  assert.equal((await analyze(openApp, 'lockedvid01')).status, 200);
});

test('one sponsorship unlocks the video for everyone; processed results are free and cannot be force-refreshed', async () => {
  const restore = stubFetch('order_TEST1');
  try {
    const app = createApp(await billingConfig(), { docStore: new MemoryDocStore() });
    const V = 'sponsored01';

    const orderRes = await post(app, '/api/billing/order', { videoId: V });
    assert.equal(orderRes.status, 200);
    const order = (await orderRes.json()) as { orderId: string; keyId: string; amount: number };
    assert.equal(order.orderId, 'order_TEST1');
    assert.equal(order.keyId, 'rzp_test_abc');

    const bad = await post(app, '/api/billing/verify', { orderId: 'order_TEST1', paymentId: 'pay_1', signature: 'nope' });
    assert.equal(bad.status, 400);
    assert.equal((await analyze(app, V)).status, 402); // a bad signature unlocks nothing

    const sig = sign(KEY_SECRET, 'order_TEST1|pay_1');
    const verifyBody = { orderId: 'order_TEST1', paymentId: 'pay_1', signature: sig };
    assert.equal((await post(app, '/api/billing/verify', verifyBody)).status, 200);
    assert.equal((await post(app, '/api/billing/verify', verifyBody)).status, 200); // idempotent

    // Anyone (no identity at all) can now use the video; the first call processes it.
    const first = await analyze(app, V);
    assert.equal(first.status, 200);
    assert.equal(((await first.json()) as { cacheHit: boolean }).cacheHit, false);

    // Later users get the stored result, and refresh/deep-scan can't make Gemini run again.
    const again = await analyze(app, V, { forceRefresh: true, deepScan: true });
    assert.equal(again.status, 200);
    assert.equal(((await again.json()) as { cacheHit: boolean }).cacheHit, true);

    assert.equal((await post(app, '/api/ask', { videoId: V, question: 'hi' })).status, 200);

    // Already sponsored with capacity left => no second order.
    assert.equal((await post(app, '/api/billing/order', { videoId: V })).status, 409);
  } finally {
    restore();
  }
});

test('webhook: signed payment.captured sponsors the video; unsigned or tampered requests are rejected', async () => {
  const restore = stubFetch('order_TEST2');
  try {
    const app = createApp(await billingConfig(), { docStore: new MemoryDocStore() });
    const V = 'webhook0001';
    await post(app, '/api/billing/order', { videoId: V });

    const event = JSON.stringify({
      event: 'payment.captured',
      payload: { payment: { entity: { id: 'pay_2', order_id: 'order_TEST2' } } },
    });

    assert.equal((await post(app, '/api/billing/webhook', event)).status, 400);
    const tampered = await post(app, '/api/billing/webhook', event, { 'x-razorpay-signature': sign('wrong', event) });
    assert.equal(tampered.status, 400);
    assert.equal((await analyze(app, V)).status, 402);

    const signed = await post(app, '/api/billing/webhook', event, { 'x-razorpay-signature': sign(WEBHOOK_SECRET, event) });
    assert.equal(signed.status, 200);
    assert.equal((await analyze(app, V)).status, 200);
  } finally {
    restore();
  }
});

test('capacity is shared per video, capped, and each extra sponsorship adds more (once per order)', async () => {
  const cfg = (await billingConfig(2)).billing;
  const billing = new Billing(new MemoryDocStore(), cfg);
  const V = 'capacity001';

  assert.equal((await billing.status(V, 'w0')).status, 'none');

  await billing.recordOrder({ orderId: 'o1', videoId: V, amountPaise: 1000 });
  await billing.grantForOrder('o1', 'p1');
  await billing.addWindow(V, 'w0');
  await billing.addWindow(V, 'w120');
  await billing.addWindow(V, 'w0'); // re-processing the same stretch is not counted twice

  assert.equal((await billing.status(V, 'w0')).status, 'active'); // already paid for
  assert.equal((await billing.status(V, 'w240')).status, 'capped'); // 3rd distinct stretch

  await billing.recordOrder({ orderId: 'o2', videoId: V, amountPaise: 1000 });
  const topped = await billing.grantForOrder('o2', 'p2');
  assert.equal(topped?.maxWindows, 4);
  assert.equal(topped?.sponsorships, 2);
  assert.equal((await billing.status(V, 'w240')).status, 'active');

  const replay = await billing.grantForOrder('o2', 'p2'); // webhook + callback both firing
  assert.equal(replay?.maxWindows, 4);
});
