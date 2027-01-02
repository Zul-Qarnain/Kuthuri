import { Hono } from 'hono';
import { requireAuth, type AppVariables } from '../auth.js';
import { nowRfc3339 } from '../domain.js';
import { ApiError } from '../errors.js';
import { readJson } from './auth.js';

export function notificationRoutes(): Hono<{ Variables: AppVariables }> {
  const app = new Hono<{ Variables: AppVariables }>();

  app.get('/notifications', requireAuth, async (c) => {
    const store = c.get('store');
    const userId = c.get('user')!.id;
    const [items, unread_count] = await Promise.all([
      store.listNotifications(userId),
      store.countUnreadNotifications(userId)
    ]);
    return c.json({ items, unread_count });
  });

  app.get('/notifications/unread-count', requireAuth, async (c) => {
    return c.json({
      unread_count: await c.get('store').countUnreadNotifications(c.get('user')!.id)
    });
  });

  app.post('/notifications/read-all', requireAuth, async (c) => {
    const updated = await c
      .get('store')
      .markAllNotificationsRead(c.get('user')!.id, nowRfc3339());
    return c.json({ updated, unread_count: 0 });
  });

  app.post('/notifications/:id/read', requireAuth, async (c) => {
    const notification = await c
      .get('store')
      .markNotificationRead(c.req.param('id')!, c.get('user')!.id, nowRfc3339());
    if (!notification) throw ApiError.notFound('notification not found');
    return c.json(notification);
  });

  app.post('/notifications/push-subscriptions', requireAuth, async (c) => {
    const body = await readJson(c) as {
      endpoint?: unknown;
      keys?: { p256dh?: unknown; auth?: unknown };
      p256dh?: unknown;
      auth?: unknown;
      subscription?: {
        endpoint?: unknown;
        keys?: { p256dh?: unknown; auth?: unknown };
      };
    };
    const input: {
      endpoint?: unknown;
      keys?: { p256dh?: unknown; auth?: unknown };
      p256dh?: unknown;
      auth?: unknown;
    } = body.subscription ?? body;
    const endpoint = input.endpoint;
    const p256dh = input.keys?.p256dh ?? input.p256dh;
    const auth = input.keys?.auth ?? input.auth;
    if (typeof endpoint !== 'string' || endpoint.trim().length === 0) {
      throw ApiError.validation('endpoint is required');
    }
    if (typeof p256dh !== 'string' || typeof auth !== 'string' || !p256dh || !auth) {
      throw ApiError.validation('keys.p256dh and keys.auth are required');
    }
    try {
      const url = new URL(endpoint);
      if (url.protocol !== 'https:') throw new Error('not https');
    } catch {
      throw ApiError.validation('endpoint must be an HTTPS URL');
    }
    await c.get('store').savePushSubscription({
      id: crypto.randomUUID(),
      user_id: c.get('user')!.id,
      endpoint,
      p256dh,
      auth,
      created_at: nowRfc3339()
    });
    return c.json({ saved: true }, 201);
  });

  app.delete('/notifications/push-subscriptions', requireAuth, async (c) => {
    let endpoint = c.req.query('endpoint');
    if (!endpoint) {
      const text = await c.req.text();
      if (text.trim()) {
        try {
          const body = JSON.parse(text) as { endpoint?: unknown };
          if (typeof body.endpoint === 'string') endpoint = body.endpoint;
        } catch {
          throw ApiError.validation('invalid JSON body');
        }
      }
    }
    if (!endpoint) throw ApiError.validation('endpoint is required');
    await c
      .get('store')
      .deletePushSubscription(c.get('user')!.id, endpoint);
    return c.json({ deleted: true });
  });

  return app;
}
