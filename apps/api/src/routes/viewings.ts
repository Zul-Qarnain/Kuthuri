/**
 * Viewing routes — port of crates/api/src/viewings.rs.
 */

import { Hono } from 'hono';
import { requireAuth, type AppVariables } from '../auth.js';
import { rfc3339 } from '../domain.js';
import { ApiError } from '../errors.js';
import { readJson } from './auth.js';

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
    return c.json(viewing, 201);
  });

  app.get('/viewings', requireAuth, async (c) => {
    const store = c.get('store');
    const user = c.get('user')!;
    return c.json({ items: await store.listViewings(user.id) });
  });

  return app;
}
