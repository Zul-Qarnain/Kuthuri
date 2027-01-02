/**
 * Favorite routes — port of crates/api/src/favorites.rs.
 */

import { Hono } from 'hono';
import { requireAuth, type AppVariables } from '../auth.js';
import { ApiError } from '../errors.js';
import { presentListing } from './listing-presenter.js';

export function favoriteRoutes(): Hono<{ Variables: AppVariables }> {
  const app = new Hono<{ Variables: AppVariables }>();

  app.get('/favorites', requireAuth, async (c) => {
    const store = c.get('store');
    const user = c.get('user')!;
    const listings = await store.listFavoriteListings(user.id);
    const items = await Promise.all(listings.map((listing) => presentListing(c, listing)));
    return c.json({ items });
  });

  app.post('/favorites/:listing_id', requireAuth, async (c) => {
    const store = c.get('store');
    const user = c.get('user')!;
    const listingId = c.req.param('listing_id')!;
    if (!(await store.listingById(listingId))) throw ApiError.notFound('listing not found');
    await store.addFavorite(user.id, listingId);
    return c.json({ favorited: true });
  });

  app.delete('/favorites/:listing_id', requireAuth, async (c) => {
    const store = c.get('store');
    const user = c.get('user')!;
    await store.removeFavorite(user.id, c.req.param('listing_id')!);
    return c.json({ favorited: false });
  });

  return app;
}
