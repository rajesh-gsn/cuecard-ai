import { extractYouTubeVideoId } from '@cuecard/shared';
import type { Context, Hono } from 'hono';
import type { AppConfig } from '../config.js';
import { isDemoPresetVideoId } from '../providers/demo.js';
import { fetchYouTubeContext } from '../providers/transcript.js';
import { Billing } from './entitlements.js';
import { renderPayPage } from './payPage.js';
import {
  createRazorpayOrder,
  verifyPaymentSignature,
  verifyWebhookSignature,
} from './razorpay.js';

/** 402 response telling the client what to show. */
export function paymentRequired(
  c: Context,
  billing: Billing,
  videoId: string,
  code: 'payment_required' | 'window_cap',
) {
  const messages = {
    payment_required: 'Nobody has processed this video yet. Sponsor it so everyone can use it.',
    window_cap: 'All sponsored stretches of this video are used. Sponsor again to add more.',
  };
  return c.json(
    {
      error: messages[code],
      code,
      videoId,
      priceInr: billing.cfg.priceInr,
      maxWindows: billing.cfg.maxWindows,
    },
    402,
  );
}

/** Videos with a sponsorship are open to everyone; demo presets are always free. */
export function billingApplies(billing: Billing, videoId: string): boolean {
  return billing.cfg.enabled && !isDemoPresetVideoId(videoId);
}

/**
 * Gate for work that costs money (running Gemini on a new stretch). Returns a Response when
 * the stretch can't be processed yet, otherwise null.
 */
export async function checkCanProcess(
  c: Context,
  billing: Billing,
  videoId: string,
  windowKey: string,
): Promise<Response | null> {
  if (!billingApplies(billing, videoId)) return null;
  const { status } = await billing.status(videoId, windowKey);
  if (status === 'active') return null;
  return paymentRequired(c, billing, videoId, status === 'capped' ? 'window_cap' : 'payment_required');
}

/** Ask/export work on any sponsored video, whatever the remaining capacity. */
export async function checkSponsored(
  c: Context,
  billing: Billing,
  videoId: string,
): Promise<Response | null> {
  if (!billingApplies(billing, videoId)) return null;
  const { entitlement } = await billing.status(videoId);
  return entitlement ? null : paymentRequired(c, billing, videoId, 'payment_required');
}

const metaCache = new Map<string, { title: string; durationSec: number } | null>();

async function videoMeta(videoId: string) {
  if (metaCache.has(videoId)) return metaCache.get(videoId) ?? null;
  const ctx = await fetchYouTubeContext(videoId).catch(() => null);
  const meta = ctx ? { title: ctx.videoTitle, durationSec: ctx.durationSec } : null;
  metaCache.set(videoId, meta);
  return meta;
}

export function registerBillingRoutes(app: Hono, config: AppConfig, billing: Billing) {
  const b = config.billing;

  app.get('/pay', (c) => {
    c.header('Cache-Control', 'no-store');
    c.header('Referrer-Policy', 'no-referrer');
    return c.html(renderPayPage());
  });

  app.get('/api/billing/config', (c) =>
    c.json({
      enabled: b.enabled,
      priceInr: b.priceInr,
      maxWindows: b.maxWindows,
      keyId: b.enabled ? b.razorpayKeyId : undefined,
    }),
  );

  app.get('/api/billing/quote', async (c) => {
    const videoId = extractYouTubeVideoId(c.req.query('videoId') ?? '');
    if (!videoId) return c.json({ error: 'Invalid video.' }, 400);

    const free = !b.enabled || isDemoPresetVideoId(videoId);
    const state = free ? null : await billing.status(videoId, 'probe');
    const meta = await videoMeta(videoId);

    return c.json({
      videoId,
      title: meta?.title,
      durationSec: meta?.durationSec,
      free,
      status: free ? 'active' : (state?.status ?? 'none'),
      sponsorships: state?.entitlement?.sponsorships ?? 0,
      windowsUsed: state?.entitlement?.windows.length ?? 0,
      priceInr: b.priceInr,
      maxWindows: b.maxWindows,
    });
  });

  app.post('/api/billing/order', async (c) => {
    if (!b.enabled) return c.json({ error: 'Billing is not enabled.' }, 400);
    if (!b.razorpayKeyId || !b.razorpayKeySecret) {
      return c.json({ error: 'Payments are not configured yet.' }, 503);
    }
    const body = (await c.req.json().catch(() => null)) as { videoId?: string } | null;
    const videoId = extractYouTubeVideoId(body?.videoId ?? '');
    if (!videoId) return c.json({ error: 'Invalid video.' }, 400);
    if (isDemoPresetVideoId(videoId)) return c.json({ error: 'This video is free.' }, 400);

    const { status } = await billing.status(videoId, 'probe');
    if (status === 'active') return c.json({ error: 'This video is already sponsored.' }, 409);

    const amountPaise = Math.round(b.priceInr * 100);
    try {
      const order = await createRazorpayOrder(b, {
        amountPaise,
        receipt: `cc_${Date.now().toString(36)}`,
        notes: { videoId },
      });
      await billing.recordOrder({ orderId: order.id, videoId, amountPaise });
      return c.json({
        orderId: order.id,
        amount: order.amount,
        currency: order.currency,
        keyId: b.razorpayKeyId,
        description: `CueCard — sponsor video ${videoId}`,
      });
    } catch (err) {
      console.warn('[cuecard-api] order creation failed:', err instanceof Error ? err.message : err);
      return c.json({ error: 'Could not start payment. Please try again.' }, 502);
    }
  });

  app.post('/api/billing/verify', async (c) => {
    if (!b.enabled) return c.json({ error: 'Billing is not enabled.' }, 400);
    const body = (await c.req.json().catch(() => null)) as {
      orderId?: string;
      paymentId?: string;
      signature?: string;
    } | null;
    const { orderId = '', paymentId = '', signature = '' } = body ?? {};
    if (!verifyPaymentSignature(orderId, paymentId, signature, b.razorpayKeySecret)) {
      return c.json({ error: 'Payment could not be verified.' }, 400);
    }
    const ent = await billing.grantForOrder(orderId, paymentId);
    if (!ent) return c.json({ error: 'Unknown order.' }, 404);
    return c.json({ ok: true, videoId: ent.videoId });
  });

  app.post('/api/billing/webhook', async (c) => {
    const raw = await c.req.text();
    const signature = c.req.header('x-razorpay-signature') ?? '';
    if (!verifyWebhookSignature(raw, signature, b.razorpayWebhookSecret)) {
      return c.json({ error: 'Invalid signature.' }, 400);
    }

    let event: {
      event?: string;
      payload?: {
        payment?: { entity?: { id?: string; order_id?: string } };
        order?: { entity?: { id?: string } };
      };
    };
    try {
      event = JSON.parse(raw);
    } catch {
      return c.json({ error: 'Invalid body.' }, 400);
    }

    if (event.event === 'payment.captured' || event.event === 'order.paid') {
      const payment = event.payload?.payment?.entity;
      const orderId = payment?.order_id ?? event.payload?.order?.entity?.id;
      if (orderId && payment?.id) {
        await billing.grantForOrder(orderId, payment.id);
      }
    }
    // Always 200 for a correctly signed event so Razorpay doesn't keep retrying unknown orders.
    return c.json({ ok: true });
  });
}
