import type { ListingRecord, PaymentRecord } from '../store.js';

export interface PaymentSession {
  redirect_url: string;
  session_id: string | null;
}

export interface PaymentSessionInput {
  payment: PaymentRecord;
  listing: ListingRecord;
  success_url: string;
  fail_url: string;
  cancel_url: string;
  ipn_url: string;
}

/** Gateway boundary used by routes; tests can inject a deterministic provider. */
export interface PaymentProvider {
  readonly mode: 'mock' | 'sslcommerz';
  createSession(input: PaymentSessionInput): Promise<PaymentSession>;
}

export class MockPaymentProvider implements PaymentProvider {
  readonly mode = 'mock' as const;

  async createSession({ payment }: PaymentSessionInput): Promise<PaymentSession> {
    return {
      redirect_url: `https://sandbox.sslcommerz.com/mock/${encodeURIComponent(payment.tran_id)}`,
      session_id: `mock_${payment.tran_id}`
    };
  }
}

interface SslCommerzResponse {
  status?: string;
  GatewayPageURL?: string;
  sessionkey?: string;
  failedreason?: string;
}

/** Fetch-based SSLCommerz session adapter. No credentials are stored here. */
export class SslCommerzProvider implements PaymentProvider {
  readonly mode = 'sslcommerz' as const;
  private readonly baseUrl: string;

  constructor(
    private readonly storeId: string,
    private readonly storePassword: string,
    sandbox = true,
    private readonly fetchImpl: typeof fetch = fetch
  ) {
    this.baseUrl = sandbox
      ? 'https://sandbox.sslcommerz.com'
      : 'https://sslcommerz.com';
  }

  async createSession(input: PaymentSessionInput): Promise<PaymentSession> {
    const { payment, listing } = input;
    const body = new URLSearchParams({
      store_id: this.storeId,
      store_passwd: this.storePassword,
      total_amount: String(payment.amount_bdt),
      currency: payment.currency,
      tran_id: payment.tran_id,
      product_name: listing.title,
      product_category: 'Real Estate',
      product_profile: 'general',
      success_url: input.success_url,
      fail_url: input.fail_url,
      cancel_url: input.cancel_url,
      ipn_url: input.ipn_url,
      cus_name: 'Kuthuri customer',
      cus_email: '',
      cus_add1: listing.area,
      cus_city: 'Dhaka',
      cus_country: 'Bangladesh',
      cus_phone: '',
      ship_name: 'Kuthuri',
      ship_add1: listing.area,
      ship_city: 'Dhaka',
      ship_country: 'Bangladesh'
    });
    const response = await this.fetchImpl(`${this.baseUrl}/gwprocess/v4/api.php`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body
    });
    const data = (await response.json()) as SslCommerzResponse;
    if (
      !response.ok ||
      data.status !== 'SUCCESS' ||
      typeof data.GatewayPageURL !== 'string' ||
      data.GatewayPageURL.length === 0
    ) {
      throw new Error(data.failedreason ?? `SSLCommerz session failed (${response.status})`);
    }
    return {
      redirect_url: data.GatewayPageURL,
      session_id: data.sessionkey ?? null
    };
  }
}

export function resolvePaymentProvider(env: Record<string, string | undefined>): PaymentProvider {
  const storeId = env.SSLCOMMERZ_STORE_ID?.trim();
  const storePassword = env.SSLCOMMERZ_STORE_PASSWD;
  if (!storeId || !storePassword) return new MockPaymentProvider();
  const sandbox = env.SSLCOMMERZ_SANDBOX?.toLowerCase() !== '0' &&
    env.SSLCOMMERZ_SANDBOX?.toLowerCase() !== 'false';
  return new SslCommerzProvider(storeId, storePassword, sandbox);
}
