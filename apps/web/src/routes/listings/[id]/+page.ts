import { error } from '@sveltejs/kit';
import { ApiError, getListing, getListings } from '$lib/api';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ params }) => {
  try {
    const listing = await getListing(params.id);
    const similarResult = await getListings({ area: listing.area });
    return {
      listing,
      similar: similarResult.items.filter((l) => l.id !== listing.id).slice(0, 3)
    };
  } catch (err) {
    if (err instanceof ApiError) {
      error(err.status, err.message);
    }
    throw err;
  }
};
