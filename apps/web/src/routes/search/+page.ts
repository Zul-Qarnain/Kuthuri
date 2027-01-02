import { getListings } from '$lib/api';
import type { ListingFilters, PropertyType } from '$lib/types';
import type { PageLoad } from './$types';

function num(value: string | null): number | undefined {
  if (value == null || value === '') return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

export const load: PageLoad = async ({ url }) => {
  const kindParam = url.searchParams.get('kind');
  const typeParam = url.searchParams.get('property_type');

  const filters: ListingFilters = {
    kind: kindParam === 'rent' || kindParam === 'sale' ? kindParam : undefined,
    area: url.searchParams.get('area') ?? undefined,
    q: url.searchParams.get('q') ?? undefined,
    min_price: num(url.searchParams.get('min_price')),
    max_price: num(url.searchParams.get('max_price')),
    beds: num(url.searchParams.get('beds')),
    property_type:
      typeParam === 'Apartment' || typeParam === 'House' || typeParam === 'Studio'
        ? (typeParam as PropertyType)
        : undefined
  };

  try {
    const { items, total } = await getListings(filters);
    return { items, total, filters, error: null as string | null };
  } catch (err) {
    return {
      items: [],
      total: 0,
      filters,
      error: err instanceof Error ? err.message : 'Could not load listings.'
    };
  }
};
