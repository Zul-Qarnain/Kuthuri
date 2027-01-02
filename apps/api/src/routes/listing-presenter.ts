import type { Context } from 'hono';
import type { AppVariables } from '../auth.js';
import { isAdmin } from '../domain.js';
import { approximateLocation } from '../location.js';
import type { ListingDto, ListingRecord } from '../store.js';

/**
 * Public listing DTOs carry approximate coordinates. Owners and admins retain
 * exact coordinates for management and moderation views; stored records and
 * geo-search continue to use the exact values.
 */
export async function presentListing(
  c: Context<{ Variables: AppVariables }>,
  listing: ListingRecord
): Promise<ListingDto> {
  const dto = await c.get('store').listingDto(listing);
  const user = c.get('user');
  const exactLocation =
    user !== undefined && (user.id === listing.owner_id || user.roles.some((role) => isAdmin(role)));
  if (exactLocation) return dto;

  const location = await approximateLocation(listing, c.get('config').locationSalt);
  return { ...dto, ...location };
}
