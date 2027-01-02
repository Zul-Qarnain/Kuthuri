/**
 * Listing routes — port of crates/api/src/listings.rs:
 * GET/POST /listings, GET/PATCH/DELETE /listings/:id, GET /me/listings.
 */

import { Hono } from 'hono';
import { optionalAuth, requireAuth, type AppVariables } from '../auth.js';
import {
  canCreateListing,
  canTransition,
  isAdmin,
  nowRfc3339,
  type ListingStatus
} from '../domain.js';
import { ApiError } from '../errors.js';
import type { ListingRecord } from '../store.js';
import {
  parseSearchFilter,
  validateNewListing,
  validatePatchListing,
  type NewListingInput,
  type PatchListingInput
} from '../validation.js';
import { readJson } from './auth.js';

export function listingRoutes(): Hono<{ Variables: AppVariables }> {
  const app = new Hono<{ Variables: AppVariables }>();

  // -------------------------------------------------------------------------
  // GET /listings (public search, published only)
  // -------------------------------------------------------------------------
  app.get('/listings', async (c) => {
    const store = c.get('store');
    const filter = parseSearchFilter(c.req.query());
    const { items, total } = store.listListings(filter);
    return c.json({
      items: items.map((l) => store.listingDto(l)),
      total,
      page: filter.page,
      per_page: filter.per_page
    });
  });

  // -------------------------------------------------------------------------
  // POST /listings (homeowner or admin; created as pending)
  // -------------------------------------------------------------------------
  app.post('/listings', requireAuth, async (c) => {
    const store = c.get('store');
    const user = c.get('user')!;
    if (!user.roles.some((r) => canCreateListing(r))) {
      throw ApiError.forbidden('only homeowners or admins can create listings');
    }
    const input = (await readJson(c)) as unknown as NewListingInput;
    const data = validateNewListing(input);
    const now = nowRfc3339();
    const listing: ListingRecord = {
      id: crypto.randomUUID(),
      owner_id: user.id,
      title: data.title,
      kind: data.kind,
      property_type: data.property_type,
      price_bdt: data.price_bdt,
      area: data.area,
      address: data.address,
      beds: data.beds,
      baths: data.baths,
      size_sqft: data.size_sqft,
      description: data.description,
      amenities: data.amenities,
      images: data.images,
      lat: data.lat,
      lng: data.lng,
      status: 'pending',
      created_at: now,
      updated_at: now
    };
    store.createListing(listing);
    return c.json(store.listingDto(listing), 201);
  });

  // -------------------------------------------------------------------------
  // GET /listings/:id
  // -------------------------------------------------------------------------
  app.get('/listings/:id', optionalAuth, (c) => {
    const store = c.get('store');
    const listing = store.listingById(c.req.param('id')!);
    if (!listing) throw ApiError.notFound('listing not found');
    if (listing.status !== 'published') {
      // Non-public listing: only the owner or an admin (with a valid Bearer
      // token) may see it; everyone else gets a 404.
      const user = c.get('user');
      const allowed =
        user !== undefined &&
        (user.id === listing.owner_id || user.roles.some((r) => isAdmin(r)));
      if (!allowed) throw ApiError.notFound('listing not found');
    }
    return c.json(store.listingDto(listing));
  });

  // -------------------------------------------------------------------------
  // PATCH /listings/:id (owner or admin)
  // -------------------------------------------------------------------------
  app.patch('/listings/:id', requireAuth, async (c) => {
    const store = c.get('store');
    const user = c.get('user')!;
    const listing = store.listingById(c.req.param('id')!);
    if (!listing) throw ApiError.notFound('listing not found');
    const admin = user.roles.some((r) => isAdmin(r));
    if (listing.owner_id !== user.id && !admin) {
      throw ApiError.forbidden('not your listing');
    }
    const patch = validatePatchListing((await readJson(c)) as PatchListingInput);

    // Status changes go through the core lifecycle. Owners may only move a
    // listing to archived/rented/sold (kind-appropriate); admins may perform
    // any valid transition.
    let newStatus: ListingStatus | undefined;
    if (patch.status !== undefined && patch.status !== listing.status) {
      const target = patch.status as ListingStatus;
      const kind = (patch.kind ?? listing.kind) as ListingRecord['kind'];
      const ownerAllowed = ['archived', 'rented', 'sold'].includes(target);
      const allowed = admin
        ? canTransition(listing.status, target, kind)
        : ownerAllowed && canTransition(listing.status, target, kind);
      if (!allowed) {
        throw ApiError.conflict(
          `invalid status transition from ${listing.status} to ${target}`
        );
      }
      newStatus = target;
    }

    const updated = store.updateListing(listing.id, {
      ...(patch.title !== undefined ? { title: patch.title } : {}),
      ...(patch.kind !== undefined ? { kind: patch.kind as ListingRecord['kind'] } : {}),
      ...(patch.property_type !== undefined ? { property_type: patch.property_type as ListingRecord['property_type'] } : {}),
      ...(patch.price_bdt !== undefined ? { price_bdt: patch.price_bdt } : {}),
      ...(patch.area !== undefined ? { area: patch.area } : {}),
      ...(patch.address !== undefined ? { address: patch.address } : {}),
      ...(patch.beds !== undefined ? { beds: patch.beds } : {}),
      ...(patch.baths !== undefined ? { baths: patch.baths } : {}),
      ...(patch.size_sqft !== undefined ? { size_sqft: patch.size_sqft } : {}),
      ...(patch.description !== undefined ? { description: patch.description } : {}),
      ...(patch.amenities !== undefined ? { amenities: patch.amenities } : {}),
      ...(patch.images !== undefined ? { images: patch.images } : {}),
      ...(patch.lat !== undefined ? { lat: patch.lat } : {}),
      ...(patch.lng !== undefined ? { lng: patch.lng } : {}),
      ...(newStatus !== undefined ? { status: newStatus } : {}),
      updated_at: nowRfc3339()
    });
    return c.json(store.listingDto(updated!));
  });

  // -------------------------------------------------------------------------
  // DELETE /listings/:id (owner or admin; hard delete with cascade)
  // -------------------------------------------------------------------------
  app.delete('/listings/:id', requireAuth, (c) => {
    const store = c.get('store');
    const user = c.get('user')!;
    const listing = store.listingById(c.req.param('id')!);
    if (!listing) throw ApiError.notFound('listing not found');
    const admin = user.roles.some((r) => isAdmin(r));
    if (listing.owner_id !== user.id && !admin) {
      throw ApiError.forbidden('not your listing');
    }
    store.deleteListing(listing.id);
    return c.json({ deleted: true });
  });

  // -------------------------------------------------------------------------
  // GET /me/listings (homeowner or admin)
  // -------------------------------------------------------------------------
  app.get('/me/listings', requireAuth, (c) => {
    const store = c.get('store');
    const user = c.get('user')!;
    if (!user.roles.some((r) => canCreateListing(r))) {
      throw ApiError.forbidden('only homeowners or admins have listings');
    }
    const items = store.listByOwner(user.id).map((l) => store.listingDto(l));
    return c.json({ items });
  });

  return app;
}
