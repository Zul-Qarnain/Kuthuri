export interface SmsOtpInput {
  phone: string;
  code: string;
}

/** SMS boundary for OTP delivery. The mock is intentional for zero-setup dev. */
export interface SmsProvider {
  readonly mode?: 'mock' | 'http';
  sendOtp(input: SmsOtpInput): Promise<void>;
}

export class MockSmsProvider implements SmsProvider {
  readonly mode = 'mock' as const;

  async sendOtp(_input: SmsOtpInput): Promise<void> {
    // Development only: KUTHURI_DEV_OTP controls whether the code is returned.
  }
}

export class HttpSmsProvider implements SmsProvider {
  readonly mode = 'http' as const;

  constructor(
    private readonly endpoint: string,
    private readonly apiKey: string,
    private readonly fetchImpl: typeof fetch = fetch
  ) {}

  async sendOtp({ phone, code }: SmsOtpInput): Promise<void> {
    const response = await this.fetchImpl(this.endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${this.apiKey}`,
        'x-api-key': this.apiKey
      },
      body: JSON.stringify({ to: phone, phone, message: `Your Kuthuri code is ${code}`, code })
    });
    if (!response.ok) throw new Error(`SMS provider returned ${response.status}`);
  }
}

export function resolveSmsProvider(env: Record<string, string | undefined>): SmsProvider {
  const endpoint = env.SMS_API_URL?.trim();
  if (!endpoint) return new MockSmsProvider();
  return new HttpSmsProvider(endpoint, env.SMS_API_KEY ?? '');
}
