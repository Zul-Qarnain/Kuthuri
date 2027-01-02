/**
 * Viewing routes — port of crates/api/src/viewings.rs.
 */

import { Hono } from 'hono';
import { requireAuth, type AppVariables } from '../auth.js';
import { rfc3339 } from '../domain.js';
import { ApiError } from '../errors.js';
import { readJson } from './auth.js';
import { emitNotification } from '../notifications.js';

const RFC3339 =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const PREFERRED_AT_ERROR =
  'preferred_at must be an RFC3339 timestamp (e.g. 2025-06-01T10:00:00Z)';

export function viewingRoutes(): Hono<{ Variables: AppVariables }> {
  const app = new Hono<{ Variables: AppVariables }>();

  app.post('/listings/:id/viewings', requireAuth, async (c) => {
    const store = c.get('store');
    const user = c.get('user')!;
    const body = (await readJson(c)) as { preferred_at?: string; message?: string };
    const parsed =
      typeof body.preferred_at === 'string' && RFC3339.test(body.preferred_at)
        ? new Date(body.preferred_at)
        : undefined;
    if (!parsed || Number.isNaN(parsed.getTime())) {
      throw ApiError.validation(PREFERRED_AT_ERROR);
    }

    if (body.message != null && typeof body.message !== 'string') {
      throw ApiError.validation('message must be a string');
    }

    const listingId = c.req.param('id')!;
    const listing = await store.listingById(listingId);
    if (!listing) throw ApiError.notFound('listing not found');
    if (listing.status !== 'published' && listing.owner_id !== user.id) {
      throw ApiError.notFound('listing not found');
    }

    const viewing = {
      id: crypto.randomUUID(),
      listing_id: listingId,
      customer_id: user.id,
      preferred_at: rfc3339(parsed),
      message: body.message ?? null,
      status: 'requested',
      created_at: rfc3339(new Date())
    };
    await store.createViewing(viewing);
    await emitNotification(store, c.get('services').push, {
      user_id: listing.owner_id,
      type: 'viewing_requested',
      title: 'New viewing request',
      body: `${user.name} requested a viewing of ${listing.title}.`,
      link: `/owner/viewings`
    });
    return c.json(viewing, 201);
  });

  app.post('/viewings/:id/decision', requireAuth, async (c) => {
    const store = c.get('store');
    const user = c.get('user')!;
    const viewing = await store.viewingById(c.req.param('id')!);
    if (!viewing) throw ApiError.notFound('viewing not found');
    const listing = await store.listingById(viewing.listing_id);
    if (!listing) throw ApiError.notFound('listing not found');
    const admin = user.roles.includes('admin');
    if (listing.owner_id !== user.id && !admin) {
      throw ApiError.forbidden('only the listing owner can decide this viewing');
    }
    if (viewing.status !== 'requested') {
      throw ApiError.conflict('viewing has already been decided');
    }
    const body = await readJson(c) as { decision?: unknown; status?: unknown };
    const decision = body.decision ?? body.status;
    const status = decision === 'accept' || decision === 'accepted' || decision === 'confirm' || decision === 'confirmed'
      ? 'accepted'
      : decision === 'decline' || decision === 'declined' || decision === 'reject' || decision === 'rejected'
        ? 'declined'
        : undefined;
    if (!status) throw ApiError.validation('decision must be accept or decline');
    const updated = await store.updateViewing(viewing.id, { status });
    await emitNotification(store, c.get('services').push, {
      user_id: viewing.customer_id,
      type: 'viewing_decided',
      title: status === 'accepted' ? 'Viewing request accepted' : 'Viewing request declined',
      body: `Your viewing request for ${listing.title} was ${status}.`,
      link: `/listings/${listing.id}`
    });
    return c.json(updated);
  });

  app.get('/viewings', requireAuth, async (c) => {
    const store = c.get('store');
    const user = c.get('user')!;
    return c.json({ items: await store.listViewings(user.id) });
  });

  return app;
}
