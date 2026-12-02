import type { BillingConfig } from '../config.js';
import type { DocStore } from './docStore.js';

/**
 * A sponsorship pays for processing a video once; the results then belong to everyone.
 * One record per video: `maxWindows` grows with each sponsorship, `windows` are the distinct
 * stretches processed so far (re-opening one is free).
 */
export interface Entitlement {
  videoId: string;
  sponsorships: number;
  lastOrderId: string;
  lastPaymentId: string;
  amountPaise: number;
  firstPaidAt: number;
  lastPaidAt: number;
  maxWindows: number;
  windows: string[];
}

export interface OrderRecord {
  orderId: string;
  videoId: string;
  amountPaise: number;
}

/** none = never sponsored, active = has capacity left, capped = all paid-for stretches used. */
export type AccessStatus = 'active' | 'none' | 'capped';

export class Billing {
  constructor(
    private readonly store: DocStore,
    readonly cfg: BillingConfig,
    private readonly now: () => number = Date.now,
  ) {}

  async get(videoId: string): Promise<Entitlement | null> {
    return this.store.get<Entitlement>('entitlements', videoId);
  }

  /** Pass a window key to ask "could this specific stretch be processed?". */
  async status(
    videoId: string,
    windowKey?: string,
  ): Promise<{ status: AccessStatus; entitlement: Entitlement | null }> {
    const ent = await this.get(videoId);
    if (!ent) return { status: 'none', entitlement: null };
    if (windowKey && !ent.windows.includes(windowKey) && ent.windows.length >= ent.maxWindows) {
      return { status: 'capped', entitlement: ent };
    }
    return { status: 'active', entitlement: ent };
  }

  async recordOrder(order: OrderRecord): Promise<void> {
    await this.store.set('orders', order.orderId, order);
  }

  /** Idempotent: an order never counts twice, so the webhook and the checkout callback can both fire. */
  async grantForOrder(orderId: string, paymentId: string): Promise<Entitlement | null> {
    const order = await this.store.get<OrderRecord>('orders', orderId);
    if (!order) return null;

    if (await this.store.get('grants', orderId)) {
      return this.get(order.videoId);
    }

    const paidAt = this.now();
    const existing = await this.get(order.videoId);
    const ent: Entitlement = existing
      ? {
          ...existing,
          sponsorships: existing.sponsorships + 1,
          lastOrderId: orderId,
          lastPaymentId: paymentId,
          amountPaise: existing.amountPaise + order.amountPaise,
          lastPaidAt: paidAt,
          maxWindows: existing.maxWindows + this.cfg.maxWindows,
        }
      : {
          videoId: order.videoId,
          sponsorships: 1,
          lastOrderId: orderId,
          lastPaymentId: paymentId,
          amountPaise: order.amountPaise,
          firstPaidAt: paidAt,
          lastPaidAt: paidAt,
          maxWindows: this.cfg.maxWindows,
          windows: [],
        };
    await this.store.set('entitlements', order.videoId, ent);
    await this.store.set('grants', orderId, { paymentId, paidAt });
    return ent;
  }

  async addWindow(videoId: string, windowKey: string): Promise<void> {
    const ent = await this.get(videoId);
    if (!ent || ent.windows.includes(windowKey)) return;
    ent.windows.push(windowKey);
    await this.store.set('entitlements', videoId, ent);
  }
}
