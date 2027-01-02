import type { Listing, ListingFilters } from './types';

const img = (id: string) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=1200&q=80`;

const PHOTOS = {
  livingRoom: img('photo-1522708323590-d8dbf17098e2'),
  livingRoomWhite: img('photo-1502672260266-1c1ef2d93688'),
  sofa: img('photo-1560448204-e02f11c3d0e2'),
  bedroom: img('photo-1493809842364-78817add7ffb'),
  bedroomWarm: img('photo-1595526114035-0d45ed16cfbf'),
  kitchen: img('photo-1484154218962-a197022b5858'),
  kitchenModern: img('photo-1556912173-3bb406ef7e77'),
  interiorChair: img('photo-1554995207-c18c203602cb'),
  houseExterior: img('photo-1600585154340-be6161a56a0c'),
  houseWhite: img('photo-1570129477492-45c003edd2be'),
  houseModern: img('photo-1580587771525-78b9dba3b914'),
  houseLuxury: img('photo-1512917774080-9991f1c4c750'),
  interiorLounge: img('photo-1600210492486-724fe5c67fb0'),
  interiorWarm: img('photo-1600607687939-ce8a6c25118c'),
  bathroom: img('photo-1584622650111-993a426fbf0a'),
  apartmentBuilding: img('photo-1460317442991-0ec209397118')
};

/**
 * Demo coordinates are pre-approximated for privacy. Keep exact seed
 * coordinates out of the web bundle; real API responses are approximated by
 * the server with its private location salt.
 */
export const SEED_LISTINGS: Listing[] = [
  {
    id: 'seed-1',
    title: 'South-facing apartment near Dhanmondi Lake',
    kind: 'rent',
    property_type: 'Apartment',
    price_bdt: 45000,
    area: 'Dhanmondi',
    address: 'Road 9A, Dhanmondi, Dhaka',
    beds: 3,
    baths: 3,
    size_sqft: 1650,
    description:
      'Sunlit 3-bedroom flat on a quiet tree-lined lane off Road 9A, a five-minute walk from Dhanmondi Lake. Wide south-facing veranda, teak wardrobes in every bedroom, 24/7 security and a dedicated parking space in the family building.',
    amenities: ['Lift', 'Generator', 'Titas gas', 'Parking', 'Security', 'Veranda'],
    images: [PHOTOS.livingRoom, PHOTOS.bedroom, PHOTOS.kitchen],
    lat: 23.7506627,
    lng: 90.3701726,
    status: 'published',
    owner: { id: 'owner-farhana', name: 'Farhana Rahman', verified: true },
    created_at: '2026-12-28T09:30:00Z'
  },
  {
    id: 'seed-2',
    title: 'Airy 3-bed residence with wide veranda',
    kind: 'rent',
    property_type: 'Apartment',
    price_bdt: 32000,
    area: 'Mirpur',
    address: 'Avenue 4, Mirpur DOHS, Dhaka',
    beds: 3,
    baths: 2,
    size_sqft: 1420,
    description:
      'Bright corner residence in Mirpur DOHS with a wide veranda overlooking the internal greenery. Lift, generator backup and Titas gas connection. Close to DOHS schools and the central park.',
    amenities: ['Lift', 'Generator', 'Titas gas', 'Veranda'],
    images: [PHOTOS.livingRoomWhite, PHOTOS.bedroomWarm, PHOTOS.bathroom],
    lat: 23.8241666,
    lng: 90.3630575,
    status: 'published',
    owner: { id: 'owner-tanvir', name: 'Tanvir Ahmed', verified: true },
    created_at: '2026-12-24T14:10:00Z'
  },
  {
    id: 'seed-3',
    title: 'Ready flat with dedicated parking',
    kind: 'sale',
    property_type: 'Apartment',
    price_bdt: 18500000,
    area: 'Uttara',
    address: 'Sector 7, Uttara, Dhaka',
    beds: 3,
    baths: 3,
    size_sqft: 1880,
    description:
      'Ready-to-move-in 3-bedroom flat in Sector 7, Uttara with a dedicated car parking space, full-load generator and 24/7 security. Regularized documents, immediate registration possible.',
    amenities: ['Lift', 'Generator', 'Parking', 'Security'],
    images: [PHOTOS.sofa, PHOTOS.kitchenModern, PHOTOS.interiorLounge],
    lat: 23.8723424,
    lng: 90.4804413,
    status: 'published',
    owner: { id: 'owner-nusrat', name: 'Nusrat Jahan', verified: true },
    created_at: '2026-12-20T11:00:00Z'
  },
  {
    id: 'seed-4',
    title: 'Spacious family flat near Eastern Mall',
    kind: 'rent',
    property_type: 'Apartment',
    price_bdt: 38000,
    area: 'Bashundhara',
    address: 'Block C, Bashundhara R/A, Dhaka',
    beds: 3,
    baths: 3,
    size_sqft: 1750,
    description:
      'Large family apartment in Bashundhara R/A block C, minutes from Eastern Mall and the lake road. Cross-ventilation, wide balcony and a well-maintained building with lift and backup generator.',
    amenities: ['Lift', 'Generator', 'Titas gas', 'Security', 'Veranda'],
    images: [PHOTOS.interiorWarm, PHOTOS.bedroom, PHOTOS.kitchen],
    lat: 23.8178509,
    lng: 90.4233321,
    status: 'published',
    owner: { id: 'owner-rezaul', name: 'Rezaul Karim', verified: true },
    created_at: '2026-12-18T08:45:00Z'
  },
  {
    id: 'seed-5',
    title: 'Modern 4-bed apartment with city view',
    kind: 'sale',
    property_type: 'Apartment',
    price_bdt: 42000000,
    area: 'Banani',
    address: 'Road 11, Banani, Dhaka',
    beds: 4,
    baths: 4,
    size_sqft: 2400,
    description:
      'Premium 4-bedroom apartment on Road 11, Banani with panoramic city views from the living room. Imported fittings, central AC provision, two parking spaces and a secure residents-only lift lobby.',
    amenities: ['Lift', 'Generator', 'Parking', 'Security'],
    images: [PHOTOS.interiorLounge, PHOTOS.bedroomWarm, PHOTOS.bathroom],
    lat: 23.7907936,
    lng: 90.4081810,
    status: 'published',
    owner: { id: 'owner-shirin', name: 'Shirin Akter', verified: true },
    created_at: '2026-12-15T16:20:00Z'
  },
  {
    id: 'seed-6',
    title: 'Cozy 2-bed flat near Moon Tower',
    kind: 'rent',
    property_type: 'Apartment',
    price_bdt: 22000,
    area: 'Mohammadpur',
    address: 'Japantoli Road, Mohammadpur, Dhaka',
    beds: 2,
    baths: 2,
    size_sqft: 1100,
    description:
      'Comfortable 2-bedroom flat a short walk from Moon Tower and Japantoli market. Ideal for a small family or couple; generator backup, gas connection and secure staircase access.',
    amenities: ['Generator', 'Titas gas', 'Security'],
    images: [PHOTOS.interiorChair, PHOTOS.bedroom, PHOTOS.kitchenModern],
    lat: 23.7751754,
    lng: 90.3650623,
    status: 'published',
    owner: { id: 'owner-mahmudul', name: 'Mahmudul Hassan', verified: true },
    created_at: '2026-12-12T10:15:00Z'
  },
  {
    id: 'seed-7',
    title: 'Lake-view 3-bed corner flat',
    kind: 'rent',
    property_type: 'Apartment',
    price_bdt: 52000,
    area: 'Dhanmondi',
    address: 'Road 15, Dhanmondi, Dhaka',
    beds: 3,
    baths: 3,
    size_sqft: 1720,
    description:
      'Corner flat with lake views from the master bedroom and a broad west-facing veranda. Newly renovated kitchen with modern tiles, lift access and covered parking for one car.',
    amenities: ['Lift', 'Generator', 'Titas gas', 'Parking', 'Veranda'],
    images: [PHOTOS.livingRoom, PHOTOS.interiorWarm, PHOTOS.bedroomWarm],
    lat: 23.7570198,
    lng: 90.3718656,
    status: 'published',
    owner: { id: 'owner-farhana', name: 'Farhana Rahman', verified: true },
    created_at: '2026-12-08T13:40:00Z'
  },
  {
    id: 'seed-8',
    title: 'Family house with rooftop terrace',
    kind: 'sale',
    property_type: 'House',
    price_bdt: 9500000,
    area: 'Mirpur',
    address: 'Lane 3, Mirpur DOHS, Dhaka',
    beds: 4,
    baths: 4,
    size_sqft: 2400,
    description:
      'Independent 4-bedroom house on a quiet DOHS lane with a usable rooftop terrace, two balconies and a private compound wall. Titas gas, deep tubewell and space for two cars.',
    amenities: ['Generator', 'Titas gas', 'Parking', 'Security', 'Veranda'],
    images: [PHOTOS.houseExterior, PHOTOS.livingRoomWhite, PHOTOS.bedroom],
    lat: 23.8231583,
    lng: 90.3684214,
    status: 'published',
    owner: { id: 'owner-tanvir', name: 'Tanvir Ahmed', verified: true },
    created_at: '2026-12-02T09:00:00Z'
  },
  {
    id: 'seed-9',
    title: 'Sunlit 2-bed near Sector 10 park',
    kind: 'rent',
    property_type: 'Apartment',
    price_bdt: 28000,
    area: 'Uttara',
    address: 'Sector 10, Uttara, Dhaka',
    beds: 2,
    baths: 2,
    size_sqft: 1150,
    description:
      'Cheerful 2-bedroom apartment facing the Sector 10 park in Uttara. Morning sun in every room, lift, generator and a children’s play area downstairs. Perfect for young families.',
    amenities: ['Lift', 'Generator', 'Titas gas', 'Security'],
    images: [PHOTOS.sofa, PHOTOS.bedroomWarm, PHOTOS.kitchen],
    lat: 23.8668664,
    lng: 90.4711256,
    status: 'published',
    owner: { id: 'owner-nusrat', name: 'Nusrat Jahan', verified: true },
    created_at: '2026-11-27T15:30:00Z'
  },
  {
    id: 'seed-10',
    title: 'Newly built 3-bed apartment',
    kind: 'sale',
    property_type: 'Apartment',
    price_bdt: 7800000,
    area: 'Bashundhara',
    address: 'Block D, Bashundhara R/A, Dhaka',
    beds: 3,
    baths: 3,
    size_sqft: 1600,
    description:
      'Newly constructed 3-bedroom apartment in Bashundhara block D with modern finishes, a wide balcony and two car parking spaces. Building completed in 2026 with full utility connections.',
    amenities: ['Lift', 'Generator', 'Parking', 'Security', 'Veranda'],
    images: [PHOTOS.houseModern, PHOTOS.interiorLounge, PHOTOS.bathroom],
    lat: 23.8196398,
    lng: 90.4338527,
    status: 'pending',
    owner: { id: 'owner-rezaul', name: 'Rezaul Karim', verified: true },
    created_at: '2026-12-30T12:00:00Z'
  },
  {
    id: 'seed-11',
    title: 'Compact studio with workspace nook',
    kind: 'rent',
    property_type: 'Studio',
    price_bdt: 18000,
    area: 'Banani',
    address: 'Road 5, Banani, Dhaka',
    beds: 1,
    baths: 1,
    size_sqft: 650,
    description:
      'Efficient studio apartment on Road 5, Banani with a dedicated workspace nook — suited for professionals. Lift, 24/7 security and prepaid meter. Available immediately.',
    amenities: ['Lift', 'Security'],
    images: [PHOTOS.interiorChair, PHOTOS.bedroomWarm],
    lat: 23.7969885,
    lng: 90.4018885,
    status: 'pending',
    owner: { id: 'owner-shirin', name: 'Shirin Akter', verified: true },
    created_at: '2026-12-29T17:25:00Z'
  },
  {
    id: 'seed-12',
    title: 'Renovated flat near Zakir Hossain Road',
    kind: 'sale',
    property_type: 'Apartment',
    price_bdt: 5500000,
    area: 'Mohammadpur',
    address: 'Zakir Hossain Road, Mohammadpur, Dhaka',
    beds: 3,
    baths: 2,
    size_sqft: 1350,
    description:
      'Well-maintained 3-bedroom flat minutes from Zakir Hossain Road with recent renovation: new tiles, painted walls and a modular kitchen. Clear title documents, ready for registration.',
    amenities: ['Generator', 'Titas gas', 'Parking'],
    images: [PHOTOS.houseWhite, PHOTOS.kitchenModern, PHOTOS.livingRoomWhite],
    lat: 23.7664743,
    lng: 90.3730167,
    status: 'published',
    owner: { id: 'owner-mahmudul', name: 'Mahmudul Hassan', verified: true },
    created_at: '2026-11-20T10:50:00Z'
  }
];

export function getSeedListing(id: string): Listing | undefined {
  return SEED_LISTINGS.find((l) => l.id === id);
}

/**
 * Demo-mode equivalent of GET /listings filtering. Honors the same filters as
 * the API: kind, area, q (title/address/area), min_price, max_price, beds
 * (at least N), property_type. Only 'published' listings are returned.
 * `page` is accepted but seed results are small enough to return whole.
 */
export function applyListingFilters(
  listings: Listing[],
  filters: ListingFilters = {}
): Listing[] {
  const q = filters.q?.trim().toLowerCase();
  return listings.filter((l) => {
    if (l.status !== 'published') return false;
    if (filters.kind && l.kind !== filters.kind) return false;
    if (filters.area && l.area !== filters.area) return false;
    if (filters.property_type && l.property_type !== filters.property_type) return false;
    if (filters.min_price != null && l.price_bdt < filters.min_price) return false;
    if (filters.max_price != null && l.price_bdt > filters.max_price) return false;
    if (filters.beds != null && l.beds < filters.beds) return false;
    if (
      q &&
      !(
        l.title.toLowerCase().includes(q) ||
        l.address.toLowerCase().includes(q) ||
        l.area.toLowerCase().includes(q)
      )
    )
      return false;
    return true;
  });
}

export function filterSeedListings(filters: ListingFilters = {}): Listing[] {
  return applyListingFilters(SEED_LISTINGS, filters);
}
