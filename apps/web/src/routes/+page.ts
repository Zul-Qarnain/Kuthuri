import { getListings } from '$lib/api';
import { AREAS } from '$lib/types';
import type { PageLoad } from './$types';

export const load: PageLoad = async () => {
  try {
    const { items, total } = await getListings({});
    return {
      featured: items.slice(0, 6),
      total,
      areaCounts: AREAS.map((area) => ({
        area,
        count: items.filter((l) => l.area === area).length
      })),
      error: null as string | null
    };
  } catch (err) {
    return {
      featured: [],
      total: 0,
      areaCounts: AREAS.map((area) => ({ area, count: 0 })),
      error: err instanceof Error ? err.message : 'Could not load listings.'
    };
  }
};
