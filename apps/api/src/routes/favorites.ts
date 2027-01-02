/**
 * Favorite routes — port of crates/api/src/favorites.rs.
 */

import { Hono } from 'hono';
import { requireAuth, type AppVariables } from '../auth.js';
import { ApiError } from '../errors.js';

export function favoriteRoutes(): Hono<{ Variables: AppVariables }> {
  const app = new Hono<{ Variables: AppVariables }>();

  app.get('/favorites', requireAuth, (c) => {
    const store = c.get('store');
    const user = c.get('user')!;
    const items = store.listFavoriteListings(user.id).map((l) => store.listingDto(l));
    return c.json({ items });
  });

  app.post('/favorites/:listing_id', requireAuth, (c) => {
    const store = c.get('store');
    const user = c.get('user')!;
    const listingId = c.req.param('listing_id')!;
    if (!store.listingById(listingId)) throw ApiError.notFound('listing not found');
    store.addFavorite(user.id, listingId);
    return c.json({ favorited: true });
  });

  app.delete('/favorites/:listing_id', requireAuth, (c) => {
    const store = c.get('store');
    const user = c.get('user')!;
    store.removeFavorite(user.id, c.req.param('listing_id')!);
    return c.json({ favorited: false });
  });

  return app;
}
