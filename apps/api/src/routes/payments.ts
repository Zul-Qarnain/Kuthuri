import { Hono, type Context } from 'hono';
import { requireAdmin, requireAuth, type AppVariables } from '../auth.js';
import type { Config } from '../config.js';
import { randomHex, nowRfc3339 } from '../domain.js';
import { ApiError } from '../errors.js';
import {
  applyPaymentStatus,
  gatewayStatus,
  verifySslCommerzSignature
} from '../payments.js';
import { emitNotification } from '../notifications.js';
import type { PaymentRecord, PaymentStatus } from '../store.js';

type PaymentContext = Context<{ Variables: AppVariables }>;
type Params = Record<string, string>;

async function readParams(c: PaymentContext): Promise<Params> {
  const text = await c.req.text();
  if (!text.trim()) return {};
  let value: unknown;
  if ((c.req.header('content-type') ?? '').includes('application/json') || text.trim().startsWith('{')) {
    try {
      value = JSON.parse(text);
    } catch {
      throw ApiError.validation('invalid JSON body');
    }
  } else {
    value = Object.fromEntries(new URLSearchParams(text));
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw ApiError.validation('invalid request body');
  }
  const result: Params = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (item !== null && item !== undefined && typeof item !== 'object') result[key] = String(item);
  }
  return result;
}

function required(params: Params, key: string): string {
  const value = params[key];
  if (!value) throw ApiError.validation(`${key} is required`);
  return value;
}

function apiBase(c: PaymentContext, config: Config): string {
  const configured = config.env.PUBLIC_API_URL?.trim();
  return (configured || new URL(c.req.url).origin).replace(/\/$/, '');
}

function validateAmount(params: Params, payment: PaymentRecord): void {
  const raw = params.amount ?? params.amount_bdt;
  if (raw !== undefined && Number(raw) !== payment.amount_bdt) {
    throw ApiError.validation('payment amount mismatch');
  }
  if (params.currency && params.currency !== payment.currency) {
    throw ApiError.validation('payment currency mismatch');
  }
}

function callbackSignatureValid(c: PaymentContext, params: Params): boolean {
  const config = c.get('config');
  const provider = c.get('services').payments;
  const password = config.env.SSLCOMMERZ_STORE_PASSWD ?? '';
  if (params.verify_sign || params.verify_key) {
    return verifySslCommerzSignature(params, password);
  }
  // Unsigned callbacks are available only for the explicit mock provider.
  // A configured SSLCommerz provider always requires a valid signature.
  return provider.mode === 'mock';
}

async function finishCallback(
  c: PaymentContext,
  params: Params,
  target: PaymentStatus,
  requireSignature: boolean
) {
  const store = c.get('store');
  const config = c.get('config');
  if (config.env.NODE_ENV === 'production' && c.get('services').payments.mode === 'mock') {
    throw ApiError.internal('payment provider is not configured');
  }
  const tranId = required(params, 'tran_id');
  const payment = await store.paymentByTranId(tranId);
  if (!payment) throw ApiError.notFound('payment not found');
  if (requireSignature || params.verify_sign || params.verify_key) {
    if (!verifySslCommerzSignature(params, config.env.SSLCOMMERZ_STORE_PASSWD ?? '')) {
      throw ApiError.validation('invalid payment signature');
    }
  } else if (!callbackSignatureValid(c, params)) {
    throw ApiError.validation('invalid payment signature');
  }
  if (params.status && gatewayStatus(params.status) !== target) {
    throw ApiError.validation('payment callback status mismatch');
  }
  validateAmount(params, payment);
  const at = nowRfc3339();
  const gatewayTransactionId =
    params.bank_txn_id ?? params.transaction_id ?? params.gateway_transaction_id;
  const result = await applyPaymentStatus(store, payment, target, at, gatewayTransactionId);
  if (result.applied && (target === 'paid' || target === 'failed')) {
    const listing = await store.listingById(payment.listing_id);
    await emitNotification(store, c.get('services').push, {
      user_id: payment.user_id,
      type: target === 'paid' ? 'payment_paid' : 'payment_failed',
      title: target === 'paid' ? 'Promotion payment received' : 'Promotion payment failed',
      body:
        target === 'paid'
          ? `Your promotion for ${listing?.title ?? 'the listing'} is now active.`
          : `Your promotion payment for ${listing?.title ?? 'the listing'} could not be completed.`,
      link: `/owner/listings/${payment.listing_id}`
    });
  }
  return c.json({ status: 'ok', payment: result.payment });
}

export function paymentRoutes(): Hono<{ Variables: AppVariables }> {
  const app = new Hono<{ Variables: AppVariables }>();

  app.post('/payments/promotions', requireAuth, async (c) => {
    const store = c.get('store');
    const user = c.get('user')!;
    if (!user.roles.includes('homeowner')) {
      throw ApiError.forbidden('only homeowners can promote listings');
    }
    if (c.get('config').env.NODE_ENV === 'production' && c.get('services').payments.mode === 'mock') {
      throw ApiError.internal('payment provider is not configured');
    }
    const params = await readParams(c);
    const listingId = required(params, 'listing_id');
    const rawAmount = params.amount_bdt ?? params.amount;
    const amount = Number(rawAmount);
    if (!rawAmount || !Number.isSafeInteger(amount) || amount <= 0) {
      throw ApiError.validation('amount_bdt must be a positive integer');
    }
    const idempotencyKey = params.idempotency_key?.trim() || randomHex(16);
    if (idempotencyKey.length > 200) throw ApiError.validation('idempotency_key is too long');
    const existing = await store.paymentByIdempotencyKey(idempotencyKey);
    if (existing) {
      if (
        existing.user_id !== user.id ||
        existing.listing_id !== listingId ||
        existing.amount_bdt !== amount
      ) {
        throw ApiError.conflict('idempotency_key was already used for another payment');
      }
      const redirectUrl =
        typeof existing.metadata.redirect_url === 'string'
          ? existing.metadata.redirect_url
          : undefined;
      if (!redirectUrl) throw ApiError.conflict('payment session is not available yet');
      return c.json({ payment: existing, redirect_url: redirectUrl });
    }

    const listing = await store.listingById(listingId);
    if (!listing) throw ApiError.notFound('listing not found');
    if (listing.owner_id !== user.id) throw ApiError.forbidden('not your listing');
    if (listing.status !== 'published') {
      throw ApiError.conflict('only published listings can be promoted');
    }
    const at = nowRfc3339();
    const draft: PaymentRecord = {
      id: crypto.randomUUID(),
      user_id: user.id,
      listing_id: listing.id,
      purpose: 'promotion',
      amount_bdt: amount,
      currency: 'BDT',
      status: 'pending',
      tran_id: `KUT-${randomHex(12)}`,
      gateway_session_id: null,
      gateway_transaction_id: null,
      idempotency_key: idempotencyKey,
      metadata: {},
      created_at: at,
      updated_at: at,
      paid_at: null
    };
    const base = apiBase(c, c.get('config'));
    const session = await c.get('services').payments.createSession({
      payment: draft,
      listing,
      success_url: `${base}/api/v1/payments/sslcommerz/success`,
      fail_url: `${base}/api/v1/payments/sslcommerz/fail`,
      cancel_url: `${base}/api/v1/payments/sslcommerz/cancel`,
      ipn_url: `${base}/api/v1/payments/sslcommerz/ipn`
    });
    const payment: PaymentRecord = {
      ...draft,
      gateway_session_id: session.session_id,
      metadata: { redirect_url: session.redirect_url }
    };
    await store.createPayment(payment);
    return c.json({ payment, redirect_url: session.redirect_url }, 201);
  });

  app.get('/payments', requireAuth, async (c) => {
    const items = await c.get('store').listPayments(c.get('user')!.id);
    return c.json({ items, total: items.length });
  });

  // Specific gateway routes must be registered before /payments/:id.
  app.post('/payments/sslcommerz/ipn', async (c) => {
    const params = await readParams(c);
    const target = gatewayStatus(params.status);
    if (!target) throw ApiError.validation('unknown payment status');
    return finishCallback(c, params, target, true);
  });

  app.post('/payments/sslcommerz/success', async (c) => {
    const params = await readParams(c);
    return finishCallback(c, params, 'paid', false);
  });
  app.post('/payments/sslcommerz/fail', async (c) => {
    const params = await readParams(c);
    return finishCallback(c, params, 'failed', false);
  });
  app.post('/payments/sslcommerz/cancel', async (c) => {
    const params = await readParams(c);
    return finishCallback(c, params, 'cancelled', false);
  });

  app.get('/payments/:id', requireAuth, async (c) => {
    const store = c.get('store');
    const user = c.get('user')!;
    const payment = await store.paymentById(c.req.param('id')!);
    if (!payment) throw ApiError.notFound('payment not found');
    const admin = user.roles.includes('admin');
    if (payment.user_id !== user.id && !admin) throw ApiError.forbidden('not your payment');
    return c.json(payment);
  });

  app.get('/admin/payments', requireAdmin, async (c) => {
    const items = await c.get('store').listAllPayments();
    return c.json({ items, total: items.length });
  });

  return app;
}
