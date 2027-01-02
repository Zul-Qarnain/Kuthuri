/**
 * Admin routes — port of crates/api/src/admin.rs.
 */

import { Hono } from 'hono';
import type { Context } from 'hono';
import { requireAdmin, type AppVariables } from '../auth.js';
import { canTransition, transitionErrorMessage, type ListingStatus } from '../domain.js';
import { ApiError } from '../errors.js';
import { parseStatusFilter } from '../validation.js';
import { userDto } from './auth.js';
import { presentListing } from './listing-presenter.js';
import { emitNotification } from '../notifications.js';

export function adminRoutes(): Hono<{ Variables: AppVariables }> {
  const app = new Hono<{ Variables: AppVariables }>();
  app.use('/admin/*', requireAdmin);

  app.get('/admin/stats', async (c) => {
    const store = c.get('store');
    return c.json({
      users: await store.countUsers(),
      listings_total: await store.countListings(),
      listings_pending: await store.countListings('pending'),
      listings_published: await store.countListings('published'),
      viewings: await store.countViewings(),
      conversations: await store.countConversations()
    });
  });

  app.get('/admin/listings', async (c) => {
    const store = c.get('store');
    const status = parseStatusFilter(c.req.query('status'));
    const listings = await store.listAllListings(status);
    const items = await Promise.all(listings.map((listing) => presentListing(c, listing)));
    return c.json({ items });
  });

  const moderate =
    (target: ListingStatus) => async (c: Context<{ Variables: AppVariables }>) => {
      const store = c.get('store');
      const listing = await store.listingById(c.req.param('id')!);
      if (!listing) throw ApiError.notFound('listing not found');
      if (!canTransition(listing.status, target, listing.kind)) {
        throw ApiError.conflict(transitionErrorMessage(listing.status, target, listing.kind));
      }
      const updated = await store.updateListing(listing.id, {
        status: target,
        updated_at: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')
      });
      if (target === 'published' || target === 'rejected') {
        await emitNotification(store, c.get('services').push, {
          user_id: listing.owner_id,
          type: target === 'published' ? 'listing_approved' : 'listing_rejected',
          title: target === 'published' ? 'Listing approved' : 'Listing rejected',
          body: `${listing.title} was ${target === 'published' ? 'approved and published' : 'rejected'}.`,
          link: `/owner/listings/${listing.id}`
        });
      }
      return c.json(await presentListing(c, updated!));
    };

  app.post('/admin/listings/:id/approve', moderate('published'));
  app.post('/admin/listings/:id/reject', moderate('rejected'));

  app.get('/admin/users', async (c) => {
    const store = c.get('store');
    return c.json({ items: (await store.listUsers()).map(userDto) });
  });

  return app;
}
