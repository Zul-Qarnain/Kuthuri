import { Hono } from 'hono';
import { requireAuth, type AppVariables } from '../auth.js';
import { nowRfc3339 } from '../domain.js';
import { ApiError } from '../errors.js';
import { emitNotification } from '../notifications.js';
import type { OfferRecord, OfferStatus } from '../store.js';
import { readJson } from './auth.js';

type Decision = 'accept' | 'decline' | 'counter';

function parseDecision(value: unknown): Decision | undefined {
  if (value === 'accept' || value === 'accepted' || value === 'approve' || value === 'approved') return 'accept';
  if (value === 'decline' || value === 'declined' || value === 'reject' || value === 'rejected') return 'decline';
  if (value === 'counter' || value === 'countered' || value === 'counter_offer') return 'counter';
  return undefined;
}

function positiveAmount(value: unknown): number | undefined {
  const amount = typeof value === 'number' ? value : Number(value);
  return Number.isSafeInteger(amount) && amount > 0 ? amount : undefined;
}

export function offerRoutes(): Hono<{ Variables: AppVariables }> {
  const app = new Hono<{ Variables: AppVariables }>();

  app.post('/listings/:id/offers', requireAuth, async (c) => {
    const store = c.get('store');
    const user = c.get('user')!;
    if (!user.roles.includes('customer')) throw ApiError.forbidden('only customers can make offers');
    const listing = await store.listingById(c.req.param('id')!);
    if (!listing) throw ApiError.notFound('listing not found');
    if (listing.kind !== 'sale') throw ApiError.conflict('offers are only available for sale listings');
    if (listing.status !== 'published') throw ApiError.conflict('listing is not public');
    if (listing.owner_id === user.id) throw ApiError.forbidden('cannot offer on your own listing');
    const body = await readJson(c) as { amount_bdt?: unknown; message?: unknown };
    const amount = positiveAmount(body.amount_bdt);
    if (amount === undefined) throw ApiError.validation('amount_bdt must be a positive integer');
    if (body.message !== undefined && body.message !== null && typeof body.message !== 'string') {
      throw ApiError.validation('message must be a string');
    }
    const message = typeof body.message === 'string' ? body.message.trim() : null;
    if (message && message.length > 2000) throw ApiError.validation('message is too long');
    const existing = await store.listOffersForListing(listing.id);
    if (existing.some((offer) => offer.customer_id === user.id && ['pending', 'countered'].includes(offer.status))) {
      throw ApiError.conflict('you already have an active offer for this listing');
    }
    const at = nowRfc3339();
    const offer: OfferRecord = {
      id: crypto.randomUUID(),
      listing_id: listing.id,
      customer_id: user.id,
      amount_bdt: amount,
      message: message || null,
      status: 'pending',
      counter_amount_bdt: null,
      created_at: at,
      updated_at: at,
      decided_at: null
    };
    await store.createOffer(offer);
    await emitNotification(store, c.get('services').push, {
      user_id: listing.owner_id,
      type: 'offer_created',
      title: 'New offer',
      body: `${user.name} offered ${amount} BDT for ${listing.title}.`,
      link: `/owner/listings/${listing.id}#offers`
    });
    return c.json(offer, 201);
  });

  app.get('/listings/:id/offers', requireAuth, async (c) => {
    const store = c.get('store');
    const user = c.get('user')!;
    const listing = await store.listingById(c.req.param('id')!);
    if (!listing) throw ApiError.notFound('listing not found');
    const all = await store.listOffersForListing(listing.id);
    const admin = user.roles.includes('admin');
    const items = listing.owner_id === user.id || admin
      ? all
      : all.filter((offer) => offer.customer_id === user.id);
    return c.json({ items, total: items.length });
  });

  app.get('/offers', requireAuth, async (c) => {
    const items = await c.get('store').listOffersForUser(c.get('user')!.id);
    return c.json({ items, total: items.length });
  });

  app.get('/offers/:id', requireAuth, async (c) => {
    const store = c.get('store');
    const user = c.get('user')!;
    const offer = await store.offerById(c.req.param('id')!);
    if (!offer) throw ApiError.notFound('offer not found');
    const listing = await store.listingById(offer.listing_id);
    const admin = user.roles.includes('admin');
    if (offer.customer_id !== user.id && listing?.owner_id !== user.id && !admin) {
      throw ApiError.forbidden('not a participant in this offer');
    }
    return c.json(offer);
  });

  app.post('/offers/:id/decision', requireAuth, async (c) => {
    const store = c.get('store');
    const user = c.get('user')!;
    const offer = await store.offerById(c.req.param('id')!);
    if (!offer) throw ApiError.notFound('offer not found');
    const listing = await store.listingById(offer.listing_id);
    if (!listing) throw ApiError.notFound('listing not found');
    const admin = user.roles.includes('admin');
    const owner = listing.owner_id === user.id;
    const customer = offer.customer_id === user.id;
    if (!owner && !admin && !customer) throw ApiError.forbidden('not a participant in this offer');
    const body = await readJson(c) as {
      decision?: unknown;
      status?: unknown;
      amount_bdt?: unknown;
      counter_amount_bdt?: unknown;
    };
    const decision = parseDecision(body.decision ?? body.status);
    if (!decision) throw ApiError.validation('decision must be accept, decline, or counter');

    // A customer may accept or decline the owner's counter-offer. Owners and
    // admins may make a decision while an offer is pending or countered.
    if (customer && !owner && !admin) {
      if (offer.status !== 'countered' || decision === 'counter') {
        throw ApiError.forbidden('only the listing owner can decide this offer');
      }
    } else {
      if (!['pending', 'countered'].includes(offer.status)) {
        throw ApiError.conflict('offer has already been decided');
      }
    }
    if (decision === 'counter') {
      if (!owner && !admin) throw ApiError.forbidden('only the listing owner can counter an offer');
      const counterAmount = positiveAmount(body.counter_amount_bdt ?? body.amount_bdt);
      if (counterAmount === undefined) {
        throw ApiError.validation('counter amount_bdt must be a positive integer');
      }
      const at = nowRfc3339();
      const updated = await store.updateOffer(offer.id, {
        status: 'countered' as OfferStatus,
        counter_amount_bdt: counterAmount,
        decided_at: null,
        updated_at: at
      });
      await emitNotification(store, c.get('services').push, {
        user_id: offer.customer_id,
        type: 'offer_countered',
        title: 'Counter-offer received',
        body: `The owner countered your offer for ${listing.title} at ${counterAmount} BDT.`,
        link: `/listings/${listing.id}#offers`
      });
      return c.json(updated);
    }
    if (!['pending', 'countered'].includes(offer.status)) {
      throw ApiError.conflict('offer has already been decided');
    }
    const at = nowRfc3339();
    const status: OfferStatus = decision === 'accept' ? 'accepted' : 'declined';
    const updated = await store.updateOffer(offer.id, {
      status,
      decided_at: at,
      updated_at: at
    });
    await emitNotification(store, c.get('services').push, {
      user_id: offer.customer_id,
      type: 'offer_decided',
      title: status === 'accepted' ? 'Offer accepted' : 'Offer declined',
      body: `Your offer for ${listing.title} was ${status}.`,
      link: `/listings/${listing.id}`
    });
    return c.json(updated);
  });

  app.post('/offers/:id/withdraw', requireAuth, async (c) => {
    const store = c.get('store');
    const user = c.get('user')!;
    const offer = await store.offerById(c.req.param('id')!);
    if (!offer) throw ApiError.notFound('offer not found');
    if (offer.customer_id !== user.id) throw ApiError.forbidden('only the customer can withdraw this offer');
    if (!['pending', 'countered'].includes(offer.status)) {
      throw ApiError.conflict('offer has already been decided');
    }
    const listing = await store.listingById(offer.listing_id);
    const at = nowRfc3339();
    const updated = await store.updateOffer(offer.id, {
      status: 'withdrawn',
      decided_at: at,
      updated_at: at
    });
    if (listing) {
      await emitNotification(store, c.get('services').push, {
        user_id: listing.owner_id,
        type: 'offer_withdrawn',
        title: 'Offer withdrawn',
        body: `${user.name} withdrew an offer for ${listing.title}.`,
        link: `/owner/listings/${listing.id}#offers`
      });
    }
    return c.json(updated);
  });

  return app;
}
