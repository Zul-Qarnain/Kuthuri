import { describe, expect, it, vi } from 'vitest';
import { buildApp } from '../src/app';
import { md5Hex } from '../src/md5';
import { MockPaymentProvider } from '../src/providers/payments';
import { MockPushSender } from '../src/providers/push';
import { MockSmsProvider } from '../src/providers/sms';
import { createStore, InMemoryStore, type Store } from '../src/store';
import { createWorkerStore } from '../src/worker-store';
import { createNeonStore, NeonStore } from '../src/db/neon-store';
import type { NeonQueryFunction } from '@neondatabase/serverless';
import { canPaymentTransition, verifySslCommerzSignature } from '../src/payments';

const CUSTOMER_PHONE = '+8801700000001';
const HOMEOWNER_PHONE = '+8801700000002';
const HOMEOWNER2_PHONE = '+8801700000004';
const ADMIN_PHONE = '+8801700000003';
const RENT_LISTING = '20000000-0000-4000-8000-000000000001';
const SALE_LISTING = '20000000-0000-4000-8000-000000000002';

type TestApp = Awaited<ReturnType<typeof buildApp>>;

async function makeApp(extraEnv: Record<string, string> = {}) {
  const store = await createStore();
  const push = new MockPushSender();
  const sms = new MockSmsProvider();
  const app = await buildApp({
    env: {
      KUTHURI_DEV_OTP: '1',
      KUTHURI_JWT_SECRET: 'test-secret',
      ...extraEnv
    },
    store,
    services: { push, sms }
  });
  return { app, store, push, sms };
}

async function req(
  app: TestApp,
  method: string,
  path: string,
  options: { body?: unknown; token?: string } = {}
): Promise<Response> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  if (options.token) headers.authorization = `Bearer ${options.token}`;
  return app.request(`/api/v1${path}`, {
    method,
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined
  });
}

async function login(app: TestApp, phone: string, role?: string) {
  const requested = await req(app, 'POST', '/auth/otp/request', { body: { phone } });
  expect(requested.status).toBe(200);
  const { dev_code } = (await requested.json()) as { dev_code: string };
  const verified = await req(app, 'POST', '/auth/otp/verify', {
    body: { phone, code: dev_code, ...(role ? { role } : {}) }
  });
  expect(verified.status).toBe(200);
  return (await verified.json()) as { access_token: string; user: { id: string } };
}

function signParams(params: Record<string, string>, password: string): Record<string, string> {
  const keys = [...params.verify_key!.split(',').map((key) => key.trim()), 'store_passwd'].sort();
  const canonical = keys
    .map((key) => `${key}=${key === 'store_passwd' ? md5Hex(password) : params[key] ?? ''}`)
    .join('&');
  return { ...params, verify_sign: md5Hex(canonical) };
}

describe('Phase 3 worker storage selection', () => {
  it('uses the seeded in-memory store without DATABASE_URL', async () => {
    const store = await createWorkerStore();
    expect(store).toBeInstanceOf(InMemoryStore);
    expect(await store.countListings()).toBe(12);
  });

  it('uses the injected Neon factory only when DATABASE_URL is set', async () => {
    const persistent = new InMemoryStore(false);
    const factory = vi.fn(async (_url: string) => persistent as Store);
    const selected = await createWorkerStore({ databaseUrl: 'postgresql://example/db' }, {
      createNeonStore: factory
    });
    expect(selected).toBe(persistent);
    expect(factory).toHaveBeenCalledWith('postgresql://example/db');
  });

  it('constructs the Neon HTTP store with a mocked client', async () => {
    const client = vi.fn() as unknown as NeonQueryFunction<false, false>;
    const store = await createNeonStore('postgresql://example/db', {
      client,
      initialize: false
    });
    expect(store).toBeInstanceOf(NeonStore);
    expect(client).not.toHaveBeenCalled();
  });
});

describe('Phase 3 payments', () => {
  it('enforces the payment state machine', () => {
    expect(canPaymentTransition('pending', 'processing')).toBe(true);
    expect(canPaymentTransition('pending', 'paid')).toBe(false);
    expect(canPaymentTransition('processing', 'paid')).toBe(true);
    expect(canPaymentTransition('paid', 'failed')).toBe(false);
    expect(canPaymentTransition('paid', 'refunded')).toBe(true);
    expect(canPaymentTransition('failed', 'paid')).toBe(false);
  });

  it('enforces homeowner ownership and idempotent promotion creation', async () => {
    const { app } = await makeApp();
    const customer = await login(app, CUSTOMER_PHONE);
    const owner = await login(app, HOMEOWNER_PHONE);
    const otherOwner = await login(app, HOMEOWNER2_PHONE);
    const input = { listing_id: RENT_LISTING, amount_bdt: 500, idempotency_key: 'promo-1' };
    expect((await req(app, 'POST', '/payments/promotions', { token: customer.access_token, body: input })).status).toBe(403);
    expect((await req(app, 'POST', '/payments/promotions', { token: otherOwner.access_token, body: input })).status).toBe(403);
    const created = await req(app, 'POST', '/payments/promotions', { token: owner.access_token, body: input });
    expect(created.status).toBe(201);
    const first = (await created.json()) as { payment: { id: string; status: string }; redirect_url: string };
    expect(first.payment.status).toBe('pending');
    expect(first.redirect_url).toContain('/mock/');
    const replay = await req(app, 'POST', '/payments/promotions', { token: owner.access_token, body: input });
    expect(replay.status).toBe(200);
    expect(((await replay.json()) as { payment: { id: string } }).payment.id).toBe(first.payment.id);
    const conflict = await req(app, 'POST', '/payments/promotions', {
      token: owner.access_token,
      body: { ...input, amount_bdt: 501 }
    });
    expect(conflict.status).toBe(409);
  });

  it('verifies IPN signatures, rejects amount mismatches, and applies promotion once', async () => {
    const password = 'test-store-password';
    const { app, store } = await makeApp({ SSLCOMMERZ_STORE_PASSWD: password });
    const owner = await login(app, HOMEOWNER_PHONE);
    const created = await req(app, 'POST', '/payments/promotions', {
      token: owner.access_token,
      body: { listing_id: RENT_LISTING, amount_bdt: 750, idempotency_key: 'promo-ipn' }
    });
    const { payment } = (await created.json()) as { payment: { tran_id: string } };
    const params = signParams({
      tran_id: payment.tran_id,
      status: 'VALID',
      amount: '750',
      currency: 'BDT',
      bank_txn_id: 'bank-1',
      verify_key: 'tran_id,status,amount,currency,bank_txn_id'
    }, password);
    expect(verifySslCommerzSignature(params, password)).toBe(true);
    const paid = await req(app, 'POST', '/payments/sslcommerz/ipn', { body: params });
    expect(paid.status).toBe(200);
    const paidBody = (await paid.json()) as { payment: { status: string; gateway_transaction_id: string } };
    expect(paidBody.payment.status).toBe('paid');
    expect(paidBody.payment.gateway_transaction_id).toBe('bank-1');
    const promoted = await store.listingById(RENT_LISTING);
    expect(promoted?.featured).toBe(true);
    const promotedUntil = promoted?.promoted_until;
    const replay = await req(app, 'POST', '/payments/sslcommerz/ipn', { body: params });
    expect(replay.status).toBe(200);
    expect((await store.listingById(RENT_LISTING))?.promoted_until).toBe(promotedUntil);

    const badAmount = signParams({
      tran_id: payment.tran_id,
      status: 'VALID',
      amount: '751',
      currency: 'BDT',
      verify_key: 'tran_id,status,amount,currency'
    }, password);
    // The payment is already paid, but amount validation still rejects a
    // mismatched replay rather than silently accepting it.
    expect((await req(app, 'POST', '/payments/sslcommerz/ipn', { body: badAmount })).status).toBe(400);
    const invalid = await req(app, 'POST', '/payments/sslcommerz/ipn', {
      body: { ...params, verify_sign: '0'.repeat(32) }
    });
    expect(invalid.status).toBe(400);
  });

  it('exposes own and admin payment lists with RBAC', async () => {
    const { app } = await makeApp();
    const owner = await login(app, HOMEOWNER_PHONE);
    const admin = await login(app, ADMIN_PHONE);
    await req(app, 'POST', '/payments/promotions', {
      token: owner.access_token,
      body: { listing_id: RENT_LISTING, amount_bdt: 100 }
    });
    expect((await req(app, 'GET', '/payments', { token: owner.access_token })).status).toBe(200);
    expect((await req(app, 'GET', '/admin/payments', { token: owner.access_token })).status).toBe(403);
    const adminResponse = await req(app, 'GET', '/admin/payments', { token: admin.access_token });
    expect(adminResponse.status).toBe(200);
    expect(((await adminResponse.json()) as { total: number }).total).toBe(1);
  });
});

describe('Phase 3 notifications', () => {
  it('stores subscriptions, emits viewing events, and supports read state', async () => {
    const { app, push } = await makeApp();
    const customer = await login(app, CUSTOMER_PHONE);
    const owner = await login(app, HOMEOWNER_PHONE);
    const subscription = await req(app, 'POST', '/notifications/push-subscriptions', {
      token: owner.access_token,
      body: { endpoint: 'https://push.example/subscription', keys: { p256dh: 'key', auth: 'auth' } }
    });
    expect(subscription.status).toBe(201);
    const viewing = await req(app, 'POST', `/listings/${RENT_LISTING}/viewings`, {
      token: customer.access_token,
      body: { preferred_at: '2026-01-01T10:00:00Z', message: 'Hello' }
    });
    expect(viewing.status).toBe(201);
    expect(push.deliveries.length).toBe(1);
    const center = await req(app, 'GET', '/notifications', { token: owner.access_token });
    const centerBody = (await center.json()) as { items: Array<{ id: string; type: string; read_at: string | null }>; unread_count: number };
    expect(centerBody.items.some((item) => item.type === 'viewing_requested')).toBe(true);
    expect(centerBody.unread_count).toBe(1);
    const id = centerBody.items[0]!.id;
    expect((await req(app, 'POST', `/notifications/${id}/read`, { token: owner.access_token })).status).toBe(200);
    expect((await req(app, 'POST', '/notifications/read-all', { token: owner.access_token })).status).toBe(200);
    expect(((await (await req(app, 'GET', '/notifications/unread-count', { token: owner.access_token })).json()) as { unread_count: number }).unread_count).toBe(0);
    expect((await req(app, 'DELETE', '/notifications/push-subscriptions?endpoint=https%3A%2F%2Fpush.example%2Fsubscription', { token: owner.access_token })).status).toBe(200);
  });

  it('emits message and viewing-decision events to the counterpart', async () => {
    const { app } = await makeApp();
    const customer = await login(app, CUSTOMER_PHONE);
    const owner = await login(app, HOMEOWNER_PHONE);
    const conversation = await req(app, 'POST', '/conversations', {
      token: customer.access_token,
      body: { listing_id: RENT_LISTING, message: 'Is this available?' }
    });
    expect(conversation.status).toBe(201);
    const conversationId = ((await conversation.json()) as { id: string }).id;
    expect((await req(app, 'POST', `/conversations/${conversationId}/messages`, {
      token: owner.access_token,
      body: { body: 'Yes, it is.' }
    })).status).toBe(201);
    const viewing = await req(app, 'POST', `/listings/${RENT_LISTING}/viewings`, {
      token: customer.access_token,
      body: { preferred_at: '2026-01-01T10:00:00Z' }
    });
    const viewingId = ((await viewing.json()) as { id: string }).id;
    expect((await req(app, 'POST', `/viewings/${viewingId}/decision`, {
      token: owner.access_token,
      body: { decision: 'accept' }
    })).status).toBe(200);
    const customerCenter = (await (await req(app, 'GET', '/notifications', {
      token: customer.access_token
    })).json()) as { items: Array<{ type: string }> };
    expect(customerCenter.items.some((item) => item.type === 'message')).toBe(true);
    expect(customerCenter.items.some((item) => item.type === 'viewing_decided')).toBe(true);
  });

  it('uses an injected SMS provider for OTP delivery', async () => {
    const { app, sms } = await makeApp();
    const send = vi.spyOn(sms, 'sendOtp');
    const response = await req(app, 'POST', '/auth/otp/request', { body: { phone: CUSTOMER_PHONE } });
    expect(response.status).toBe(200);
    expect(send).toHaveBeenCalledOnce();
  });
});

describe('Phase 3 reviews', () => {
  it('requires an interaction, permits one review, and supports owner response and moderation', async () => {
    const { app } = await makeApp();
    const customer = await login(app, CUSTOMER_PHONE);
    const owner = await login(app, HOMEOWNER_PHONE);
    const admin = await login(app, ADMIN_PHONE);
    const noInteraction = await req(app, 'POST', `/listings/${RENT_LISTING}/reviews`, {
      token: customer.access_token,
      body: { rating: 5, comment: 'Great home' }
    });
    expect(noInteraction.status).toBe(403);
    await req(app, 'POST', `/listings/${RENT_LISTING}/viewings`, {
      token: customer.access_token,
      body: { preferred_at: '2026-01-01T10:00:00Z' }
    });
    const created = await req(app, 'POST', `/listings/${RENT_LISTING}/reviews`, {
      token: customer.access_token,
      body: { rating: 5, comment: 'Great home' }
    });
    expect(created.status).toBe(201);
    const review = (await created.json()) as { id: string };
    expect((await req(app, 'POST', `/listings/${RENT_LISTING}/reviews`, {
      token: customer.access_token,
      body: { rating: 4, comment: 'Again' }
    })).status).toBe(409);
    const response = await req(app, 'POST', `/reviews/${review.id}/response`, {
      token: owner.access_token,
      body: { response: 'Thank you.' }
    });
    expect(response.status).toBe(200);
    expect(((await response.json()) as { response: string }).response).toBe('Thank you.');
    expect((await req(app, 'PATCH', `/admin/reviews/${review.id}`, {
      token: admin.access_token,
      body: { hidden: true }
    })).status).toBe(200);
    const publicReviews = await req(app, 'GET', `/listings/${RENT_LISTING}/reviews`);
    expect(((await publicReviews.json()) as { items: unknown[] }).items).toHaveLength(0);
    expect((await req(app, 'DELETE', `/admin/reviews/${review.id}`, { token: admin.access_token })).status).toBe(200);
  });
});

describe('Phase 3 offers', () => {
  it('supports sale offers, counter-offers, customer acceptance, and RBAC', async () => {
    const { app } = await makeApp();
    const customer = await login(app, CUSTOMER_PHONE);
    const owner = await login(app, HOMEOWNER2_PHONE);
    const created = await req(app, 'POST', `/listings/${SALE_LISTING}/offers`, {
      token: customer.access_token,
      body: { amount_bdt: 18_000_000, message: 'Interested' }
    });
    expect(created.status).toBe(201);
    const offer = (await created.json()) as { id: string; status: string };
    expect(offer.status).toBe('pending');
    expect((await req(app, 'POST', `/listings/${SALE_LISTING}/offers`, {
      token: customer.access_token,
      body: { amount_bdt: 18_100_000 }
    })).status).toBe(409);
    expect((await req(app, 'POST', `/offers/${offer.id}/decision`, {
      token: customer.access_token,
      body: { decision: 'accept' }
    })).status).toBe(403);
    const counter = await req(app, 'POST', `/offers/${offer.id}/decision`, {
      token: owner.access_token,
      body: { decision: 'counter', counter_amount_bdt: 18_200_000 }
    });
    expect(counter.status).toBe(200);
    expect(((await counter.json()) as { status: string; counter_amount_bdt: number }).status).toBe('countered');
    const accepted = await req(app, 'POST', `/offers/${offer.id}/decision`, {
      token: customer.access_token,
      body: { decision: 'accept' }
    });
    expect(accepted.status).toBe(200);
    expect(((await accepted.json()) as { status: string }).status).toBe('accepted');
    expect((await req(app, 'POST', `/offers/${offer.id}/decision`, {
      token: owner.access_token,
      body: { decision: 'decline' }
    })).status).toBe(409);
  });

  it('rejects offers on rent listings and invalid amounts', async () => {
    const { app } = await makeApp();
    const customer = await login(app, CUSTOMER_PHONE);
    expect((await req(app, 'POST', `/listings/${RENT_LISTING}/offers`, {
      token: customer.access_token,
      body: { amount_bdt: 100 }
    })).status).toBe(409);
    expect((await req(app, 'POST', `/listings/${SALE_LISTING}/offers`, {
      token: customer.access_token,
      body: { amount_bdt: 0 }
    })).status).toBe(400);
  });
});
