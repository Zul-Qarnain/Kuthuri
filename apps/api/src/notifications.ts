import { nowRfc3339 } from './domain.js';
import type { PushSender } from './providers/push.js';
import type { NotificationRecord, Store } from './store.js';

export interface NotificationInput {
  user_id: string;
  type: string;
  title: string;
  body: string;
  link?: string | null;
}

/**
 * Persist the in-app notification first. Push delivery is best-effort and must
 * never roll back the viewing, message, moderation, payment, review, or offer
 * operation that caused it.
 */
export async function emitNotification(
  store: Store,
  push: PushSender,
  input: NotificationInput
): Promise<NotificationRecord> {
  const notification: NotificationRecord = {
    id: crypto.randomUUID(),
    user_id: input.user_id,
    type: input.type,
    title: input.title,
    body: input.body,
    link: input.link ?? null,
    read_at: null,
    created_at: nowRfc3339()
  };
  await store.createNotification(notification);
  const payload = {
    type: notification.type,
    title: notification.title,
    body: notification.body,
    link: notification.link
  };
  try {
    const subscriptions = await store.listPushSubscriptions(notification.user_id);
    await Promise.all(
      subscriptions.map(async (subscription) => {
        try {
          await push.send(subscription, payload);
        } catch {
          // A broken push endpoint must not make the API operation fail.
        }
      })
    );
  } catch {
    // Push is best-effort; the in-app notification is already persisted.
  }
  return notification;
}
