import { addDays } from './domain.js';
import { md5Hex } from './md5.js';
import { ApiError } from './errors.js';
import type { PaymentRecord, PaymentStatus, Store } from './store.js';

export function canPaymentTransition(from: PaymentStatus, to: PaymentStatus): boolean {
  if (from === to) return true;
  switch (from) {
    case 'pending':
      return to === 'processing' || to === 'failed' || to === 'cancelled';
    case 'processing':
      return to === 'paid' || to === 'failed' || to === 'cancelled';
    case 'paid':
      return to === 'refunded';
    default:
      return false;
  }
}

/**
 * Apply a gateway state transition. A pending payment is moved through
 * processing before it can become paid, matching the gateway lifecycle.
 * Replaying an already-applied terminal state is a no-op.
 */
export async function applyPaymentStatus(
  store: Store,
  payment: PaymentRecord,
  target: PaymentStatus,
  at: string,
  gatewayTransactionId?: string
): Promise<{ payment: PaymentRecord; applied: boolean }> {
  let current = payment;
  let applied = false;
  if (target === 'paid' && current.status === 'pending') {
    const processing = await store.updatePayment(current.id, {
      status: 'processing',
      updated_at: at
    });
    if (!processing) throw ApiError.notFound('payment not found');
    current = processing;
  }
  if (current.status === target) return { payment: current, applied };
  if (!canPaymentTransition(current.status, target)) {
    throw ApiError.conflict(`invalid payment status transition from ${current.status} to ${target}`);
  }
  const updated = await store.updatePayment(current.id, {
    status: target,
    updated_at: at,
    ...(target === 'paid' ? { paid_at: current.paid_at ?? at } : {}),
    ...(gatewayTransactionId ? { gateway_transaction_id: gatewayTransactionId } : {})
  });
  if (!updated) throw ApiError.notFound('payment not found');
  applied = true;

  if (target === 'paid') {
    const listing = await store.listingById(current.listing_id);
    if (listing) {
      const proposed = addDays(at, 30);
      const promotedUntil =
        listing.promoted_until && listing.promoted_until > proposed
          ? listing.promoted_until
          : proposed;
      await store.updateListing(listing.id, {
        featured: true,
        promoted_until: promotedUntil,
        updated_at: at
      });
    }
  }
  return { payment: updated, applied };
}

export function gatewayStatus(value: string | undefined): PaymentStatus | undefined {
  switch (value?.trim().toUpperCase()) {
    case 'VALID':
    case 'PAID':
    case 'SUCCESS':
    case 'COMPLETED':
      return 'paid';
    case 'PROCESSING':
    case 'PENDING':
      return 'processing';
    case 'FAILED':
    case 'FAIL':
    case 'INVALID':
      return 'failed';
    case 'CANCELLED':
    case 'CANCELED':
    case 'CANCEL':
      return 'cancelled';
    case 'REFUNDED':
      return 'refunded';
    default:
      return undefined;
  }
}

/**
 * SSLCommerz verify_sign: sort verify_key fields, add the MD5-hashed store
 * password, concatenate key=value pairs, and MD5-hash the result.
 */
export function verifySslCommerzSignature(
  params: Record<string, string>,
  storePassword: string
): boolean {
  const verifySign = params.verify_sign;
  const verifyKey = params.verify_key;
  if (!verifySign || !verifyKey) return false;
  const keys = [...new Set(
    verifyKey
      .split(',')
      .map((key) => key.trim())
      .filter((key) => key.length > 0 && key !== 'verify_sign' && key !== 'store_passwd')
  )];
  if (keys.length === 0) return false;
  keys.push('store_passwd');
  keys.sort();
  const canonical = keys
    .map((key) => `${key}=${key === 'store_passwd' ? md5Hex(storePassword) : params[key] ?? ''}`)
    .join('&');
  const expected = md5Hex(canonical);
  if (expected.length !== verifySign.length) return false;
  let difference = 0;
  for (let index = 0; index < expected.length; index += 1) {
    difference |= expected.charCodeAt(index) ^ verifySign.charCodeAt(index);
  }
  return difference === 0;
}
