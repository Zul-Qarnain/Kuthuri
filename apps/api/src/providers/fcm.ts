import type { PushPayload } from './push.js';

/** FCM is a separate native-mobile boundary; no FCM credentials are required. */
export interface FcmSender {
  send(token: string, payload: PushPayload): Promise<void>;
}

export class NoopFcmSender implements FcmSender {
  async send(_token: string, _payload: PushPayload): Promise<void> {}
}
