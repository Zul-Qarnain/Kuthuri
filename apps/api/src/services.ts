import type { PaymentProvider } from './providers/payments.js';
import type { PushSender } from './providers/push.js';
import type { SmsProvider } from './providers/sms.js';

export interface AppServices {
  payments: PaymentProvider;
  push: PushSender;
  sms: SmsProvider;
}
