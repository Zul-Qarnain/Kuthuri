import type { PushSubscriptionRecord } from '../store.js';

export interface PushPayload {
  type: string;
  title: string;
  body: string;
  link: string | null;
}

/** Push delivery boundary. Subscriptions are stored even when delivery is off. */
export interface PushSender {
  send(subscription: PushSubscriptionRecord, payload: PushPayload): Promise<void>;
}

export class NoopPushSender implements PushSender {
  async send(_subscription: PushSubscriptionRecord, _payload: PushPayload): Promise<void> {}
}

/** Test sender that records deliveries without performing network I/O. */
export class MockPushSender implements PushSender {
  readonly deliveries: Array<{ subscription: PushSubscriptionRecord; payload: PushPayload }> = [];

  async send(subscription: PushSubscriptionRecord, payload: PushPayload): Promise<void> {
    this.deliveries.push({ subscription, payload });
  }
}

/**
 * VAPID configuration boundary. Web Push encryption/signing is deliberately
 * kept behind this interface so a Node/Worker-safe web-push adapter can be
 * supplied without adding a Node-only dependency to the Worker graph.
 */
export class VapidPushSender implements PushSender {
  constructor(
    readonly publicKey: string,
    readonly privateKey: string
  ) {}

  async send(_subscription: PushSubscriptionRecord, _payload: PushPayload): Promise<void> {
    throw new Error('Web Push delivery requires an injected VAPID sender adapter');
  }
}

export function resolvePushSender(env: Record<string, string | undefined>): PushSender {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) return new NoopPushSender();
  return new VapidPushSender(env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);
}
