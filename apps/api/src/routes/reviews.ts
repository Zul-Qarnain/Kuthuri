import { Hono } from 'hono';
import { requireAdmin, requireAuth, type AppVariables } from '../auth.js';
import { nowRfc3339 } from '../domain.js';
import { ApiError } from '../errors.js';
import { emitNotification } from '../notifications.js';
import type { Store } from '../store.js';
import { readJson } from './auth.js';

async function hasInteraction(store: Store, listingId: string, customerId: string): Promise<boolean> {
  const [viewings, conversation] = await Promise.all([
    store.listViewings(customerId),
    store.conversationByListingCustomer(listingId, customerId)
  ]);
  return (
    viewings.some(
      (viewing) => viewing.listing_id === listingId && viewing.role_in_viewing === 'customer'
    ) || conversation !== undefined
  );
}

export function reviewRoutes(): Hono<{ Variables: AppVariables }> {
  const app = new Hono<{ Variables: AppVariables }>();

  app.get('/listings/:id/reviews', async (c) => {
    const store = c.get('store');
    const listingId = c.req.param('id')!;
    const listing = await store.listingById(listingId);
    if (!listing) throw ApiError.notFound('listing not found');
    const items = await store.listReviews(listingId);
    const average_rating = items.length
      ? Math.round((items.reduce((sum, review) => sum + review.rating, 0) / items.length) * 100) / 100
      : 0;
    return c.json({ items, total: items.length, average_rating });
  });

  app.post('/listings/:id/reviews', requireAuth, async (c) => {
    const store = c.get('store');
    const user = c.get('user')!;
    if (!user.roles.includes('customer')) {
      throw ApiError.forbidden('only customers can review listings');
    }
    const listing = await store.listingById(c.req.param('id')!);
    if (!listing) throw ApiError.notFound('listing not found');
    if (listing.status !== 'published') throw ApiError.conflict('listing is not public');
    if (listing.owner_id === user.id) throw ApiError.forbidden('cannot review your own listing');
    if (!(await hasInteraction(store, listing.id, user.id))) {
      throw ApiError.forbidden('a viewing request or conversation is required before reviewing');
    }
    if (await store.reviewByListingCustomer(listing.id, user.id)) {
      throw ApiError.conflict('you have already reviewed this listing');
    }
    const body = await readJson(c) as { rating?: unknown; comment?: unknown };
    if (typeof body.rating !== 'number' || !Number.isInteger(body.rating) || body.rating < 1 || body.rating > 5) {
      throw ApiError.validation('rating must be an integer from 1 to 5');
    }
    if (typeof body.comment !== 'string' || body.comment.trim().length === 0) {
      throw ApiError.validation('comment must not be empty');
    }
    if (body.comment.length > 2000) throw ApiError.validation('comment is too long');
    const at = nowRfc3339();
    const review = {
      id: crypto.randomUUID(),
      listing_id: listing.id,
      customer_id: user.id,
      rating: body.rating,
      comment: body.comment.trim(),
      response: null,
      response_at: null,
      hidden: false,
      created_at: at,
      updated_at: at
    };
    await store.createReview(review);
    await emitNotification(store, c.get('services').push, {
      user_id: listing.owner_id,
      type: 'review_created',
      title: 'New listing review',
      body: `${user.name} left a ${review.rating}-star review for ${listing.title}.`,
      link: `/listings/${listing.id}#reviews`
    });
    return c.json(review, 201);
  });

  app.post('/reviews/:id/response', requireAuth, async (c) => {
    const store = c.get('store');
    const user = c.get('user')!;
    const review = await store.reviewById(c.req.param('id')!);
    if (!review) throw ApiError.notFound('review not found');
    const listing = await store.listingById(review.listing_id);
    if (!listing) throw ApiError.notFound('listing not found');
    const admin = user.roles.includes('admin');
    if (listing.owner_id !== user.id && !admin) {
      throw ApiError.forbidden('only the listing owner can respond');
    }
    const body = await readJson(c) as { response?: unknown };
    if (typeof body.response !== 'string' || body.response.trim().length === 0) {
      throw ApiError.validation('response must not be empty');
    }
    if (body.response.length > 2000) throw ApiError.validation('response is too long');
    const at = nowRfc3339();
    const updated = await store.updateReview(review.id, {
      response: body.response.trim(),
      response_at: at,
      updated_at: at
    });
    await emitNotification(store, c.get('services').push, {
      user_id: review.customer_id,
      type: 'review_response',
      title: 'Response to your review',
      body: `The owner responded to your review of ${listing.title}.`,
      link: `/listings/${listing.id}#reviews`
    });
    return c.json(updated);
  });

  app.get('/admin/reviews', requireAdmin, async (c) => {
    const store = c.get('store');
    const listingId = c.req.query('listing_id');
    const items = listingId
      ? await store.listReviews(listingId, true)
      : await store.listAllReviews();
    return c.json({ items, total: items.length });
  });

  app.patch('/admin/reviews/:id', requireAdmin, async (c) => {
    const store = c.get('store');
    const review = await store.reviewById(c.req.param('id')!);
    if (!review) throw ApiError.notFound('review not found');
    const body = await readJson(c) as { hidden?: unknown };
    if (typeof body.hidden !== 'boolean') throw ApiError.validation('hidden must be a boolean');
    const updated = await store.updateReview(review.id, {
      hidden: body.hidden,
      updated_at: nowRfc3339()
    });
    return c.json(updated);
  });

  app.delete('/admin/reviews/:id', requireAdmin, async (c) => {
    const store = c.get('store');
    const review = await store.reviewById(c.req.param('id')!);
    if (!review) throw ApiError.notFound('review not found');
    await store.deleteReview(review.id);
    return c.json({ deleted: true });
  });

  return app;
}
