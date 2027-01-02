import { describe, expect, it, vi } from 'vitest';
import { md5Hex } from '../src/md5';
import { SslCommerzProvider } from '../src/providers/payments';
import { HttpSmsProvider } from '../src/providers/sms';
import { seedRecords } from '../src/seed';
import type { PaymentRecord } from '../src/store';

describe('Phase 3 provider adapters', () => {
  it('implements MD5 known vectors for the legacy gateway signature', () => {
    expect(md5Hex('')).toBe('d41d8cd98f00b204e9800998ecf8427e');
    expect(md5Hex('abc')).toBe('900150983cd24fb0d6963f7d28e17f72');
    expect(md5Hex('The quick brown fox jumps over the lazy dog')).toBe(
      '9e107d9d372bb6826bd81d3542a419d6'
    );
  });

  it('creates an SSLCommerz sandbox session with a mocked fetch', async () => {
    const listing = seedRecords().listings[0]!;
    const at = '2026-01-01T00:00:00Z';
    const payment: PaymentRecord = {
      id: 'payment-1',
      user_id: 'user-1',
      listing_id: listing.id,
      purpose: 'promotion',
      amount_bdt: 500,
      currency: 'BDT',
      status: 'pending',
      tran_id: 'tran-1',
      gateway_session_id: null,
      gateway_transaction_id: null,
      idempotency_key: 'key-1',
      metadata: {},
      created_at: at,
      updated_at: at,
      paid_at: null
    };
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      const body = init?.body as URLSearchParams;
      expect(body.get('store_id')).toBe('store-id');
      expect(body.get('tran_id')).toBe('tran-1');
      expect(body.get('total_amount')).toBe('500');
      return new Response(
        JSON.stringify({
          status: 'SUCCESS',
          GatewayPageURL: 'https://sandbox.sslcommerz.com/session/tran-1',
          sessionkey: 'session-1'
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    });
    const provider = new SslCommerzProvider(
      'store-id',
      'store-password',
      true,
      fetchMock as unknown as typeof fetch
    );
    const session = await provider.createSession({
      payment,
      listing,
      success_url: 'https://api.example/success',
      fail_url: 'https://api.example/fail',
      cancel_url: 'https://api.example/cancel',
      ipn_url: 'https://api.example/ipn'
    });
    expect(session.redirect_url).toContain('sandbox.sslcommerz.com');
    expect(session.session_id).toBe('session-1');
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('sends OTPs through the configured HTTP aggregator', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response(null, { status: 200 }));
    const provider = new HttpSmsProvider(
      'https://sms.example/otp',
      'secret-key',
      fetchMock as unknown as typeof fetch
    );
    await provider.sendOtp({ phone: '+8801700000001', code: '123456' });
    const [, init] = fetchMock.mock.calls[0]!;
    expect(JSON.parse(String(init?.body))).toMatchObject({
      to: '+8801700000001',
      code: '123456'
    });
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});
