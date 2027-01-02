/**
 * Demo seed data — identical to crates/api/src/seed.rs (Rust).
 * Fixed UUIDs keep the seed deterministic. Inserted when the users table is
 * empty (the in-memory dev store seeds on construction).
 */

import type { ListingRecord, UserRecord } from './store.js';

export const SEED_CUSTOMER_ID = '10000000-0000-4000-8000-000000000001';
export const SEED_HOMEOWNER_ID = '10000000-0000-4000-8000-000000000002';
export const SEED_ADMIN_ID = '10000000-0000-4000-8000-000000000003';
export const SEED_HOMEOWNER2_ID = '10000000-0000-4000-8000-000000000004';

interface SeedUser {
  id: string;
  phone: string;
  name: string;
  role: 'customer' | 'homeowner' | 'admin';
}

const SEED_USERS: SeedUser[] = [
  {
    id: SEED_CUSTOMER_ID,
    phone: '+8801700000001',
    name: 'Arif Rahman',
    role: 'customer'
  },
  {
    id: SEED_HOMEOWNER_ID,
    phone: '+8801700000002',
    name: 'Sharmin Akter',
    role: 'homeowner'
  },
  {
    id: SEED_ADMIN_ID,
    phone: '+8801700000003',
    name: 'Kuthuri Admin',
    role: 'admin'
  },
  {
    id: SEED_HOMEOWNER2_ID,
    phone: '+8801700000004',
    name: 'Tanvir Hasan',
    role: 'homeowner'
  }
];

interface SeedListing {
  id: string;
  owner_id: string;
  title: string;
  kind: 'rent' | 'sale';
  property_type: string;
  price_bdt: number;
  area: string;
  address: string;
  beds: number;
  baths: number;
  size_sqft: number;
  description: string;
  amenities: string[];
  lat: number;
  lng: number;
  status: 'pending' | 'published';
  created_at: string;
}

function img(photoId: string): string {
  return `https://images.unsplash.com/${photoId}?w=1200&q=80`;
}

// Unsplash photo IDs of apartments/interiors (stable, hotlinkable).
const PHOTOS = [
  'photo-1522708323590-d24dbb6b0267',
  'photo-1502672260266-1c1ef2d93688',
  'photo-1560448204-e02f11c3d0e2',
  'photo-1493809842364-78817add7ffb',
  'photo-1484154218962-a197022b5858',
  'photo-1512917774080-9991f1c4c750',
  'photo-1560185007-cde436f6a4d0',
  'photo-1560185127-6ed189bf02f4',
  'photo-1554995207-c18c203602cb',
  'photo-1536376072261-38c75010e6c9',
  'photo-1600585154340-be6161a56a0c',
  'photo-1600607687939-ce8a6c25118c',
  'photo-1600566753086-00f18fb6b3ea',
  'photo-1600047509807-ba8f99d2cdde',
  'photo-1586023492125-27b2c045efd7',
  'photo-1567767292278-a4f21aa2d36e'
] as const;

function photos(start: number, count: number): string[] {
  return Array.from({ length: count }, (_, i) => img(PHOTOS[(start + i) % PHOTOS.length]!));
}

const SEED_LISTINGS: SeedListing[] = [
  {
    id: '20000000-0000-4000-8000-000000000001',
    owner_id: SEED_HOMEOWNER_ID,
    title: 'Spacious 2-bedroom apartment in Dhanmondi',
    kind: 'rent',
    property_type: 'apartment',
    price_bdt: 45_000,
    area: 'Dhanmondi',
    address: 'Road 5, Dhanmondi R/A',
    beds: 2,
    baths: 2,
    size_sqft: 1050,
    description:
      'Bright, airy flat a short walk from Dhanmondi Lake. Perfect for a small family.',
    amenities: ['lift', 'generator', 'gas', 'parking', 'security'],
    lat: 23.7471,
    lng: 90.3752,
    status: 'published',
    created_at: '2025-01-03T09:00:00Z'
  },
  {
    id: '20000000-0000-4000-8000-000000000002',
    owner_id: SEED_HOMEOWNER2_ID,
    title: 'Modern duplex for sale near Dhanmondi Lake',
    kind: 'sale',
    property_type: 'duplex',
    price_bdt: 18_500_000,
    area: 'Dhanmondi',
    address: 'Road 11, Dhanmondi',
    beds: 4,
    baths: 4,
    size_sqft: 2400,
    description: 'Contemporary duplex with a rooftop terrace, minutes from the lake.',
    amenities: ['lift', 'generator', 'parking', 'security', 'balcony', 'central ac'],
    lat: 23.7452,
    lng: 90.3731,
    status: 'published',
    created_at: '2025-01-04T09:00:00Z'
  },
  {
    id: '20000000-0000-4000-8000-000000000003',
    owner_id: SEED_HOMEOWNER_ID,
    title: 'Family flat in Mirpur DOHS area',
    kind: 'rent',
    property_type: 'apartment',
    price_bdt: 25_000,
    area: 'Mirpur',
    address: 'DOHS Mirror, Mirpur',
    beds: 3,
    baths: 2,
    size_sqft: 1200,
    description: 'Quiet gated community flat with covered parking and a small balcony.',
    amenities: ['lift', 'generator', 'parking', 'security', 'water supply'],
    lat: 23.8231,
    lng: 90.3662,
    status: 'published',
    created_at: '2025-01-05T09:00:00Z'
  },
  {
    id: '20000000-0000-4000-8000-000000000004',
    owner_id: SEED_HOMEOWNER2_ID,
    title: 'Affordable 3-bed house in Mirpur',
    kind: 'sale',
    property_type: 'house',
    price_bdt: 6_500_000,
    area: 'Mirpur',
    address: 'Block C, Mirpur 10',
    beds: 3,
    baths: 3,
    size_sqft: 1600,
    description: 'Well-built single unit house with a private yard, ready to move in.',
    amenities: ['generator', 'gas', 'parking', 'water supply'],
    lat: 23.8215,
    lng: 90.3646,
    status: 'published',
    created_at: '2025-01-06T09:00:00Z'
  },
  {
    id: '20000000-0000-4000-8000-000000000005',
    owner_id: SEED_HOMEOWNER_ID,
    title: 'Gated community apartment in Uttara Sector 7',
    kind: 'rent',
    property_type: 'apartment',
    price_bdt: 35_000,
    area: 'Uttara',
    address: 'Sector 7, Uttara R/A',
    beds: 2,
    baths: 2,
    size_sqft: 1100,
    description: 'Modern apartment in a secure gated community near Uttara courtyard.',
    amenities: ['lift', 'generator', 'parking', 'security', 'gym'],
    lat: 23.8769,
    lng: 90.3805,
    status: 'published',
    created_at: '2025-01-07T09:00:00Z'
  },
  {
    id: '20000000-0000-4000-8000-000000000006',
    owner_id: SEED_HOMEOWNER2_ID,
    title: 'Luxury studio investment in Uttara',
    kind: 'sale',
    property_type: 'studio',
    price_bdt: 8_500_000,
    area: 'Uttara',
    address: 'Sector 10, Uttara',
    beds: 1,
    baths: 1,
    size_sqft: 650,
    description: 'Fully furnished studio ideal for rental yield near the Uttara rail station.',
    amenities: ['lift', 'generator', 'furnished', 'security', 'backup power'],
    lat: 23.8749,
    lng: 90.3785,
    status: 'published',
    created_at: '2025-01-08T09:00:00Z'
  },
  {
    id: '20000000-0000-4000-8000-000000000007',
    owner_id: SEED_HOMEOWNER2_ID,
    title: 'Serviced apartment in Bashundhara R/A',
    kind: 'rent',
    property_type: 'apartment',
    price_bdt: 55_000,
    area: 'Bashundhara',
    address: 'Block D, Bashundhara R/A',
    beds: 2,
    baths: 2,
    size_sqft: 1150,
    description: 'Serviced residence with housekeeping, near Bashundhara City mall.',
    amenities: ['lift', 'generator', 'furnished', 'security', 'central ac'],
    lat: 23.8161,
    lng: 90.4356,
    status: 'published',
    created_at: '2025-01-09T09:00:00Z'
  },
  {
    id: '20000000-0000-4000-8000-000000000008',
    owner_id: SEED_HOMEOWNER_ID,
    title: 'Premium house in Bashundhara Gate 2',
    kind: 'sale',
    property_type: 'house',
    price_bdt: 24_000_000,
    area: 'Bashundhara',
    address: 'Gate 2, Bashundhara R/A',
    beds: 5,
    baths: 5,
    size_sqft: 3200,
    description: 'Large detached house with garden and double garage in a premium address.',
    amenities: ['generator', 'parking', 'security', 'garden', 'backup power'],
    lat: 23.8141,
    lng: 90.4336,
    status: 'pending',
    created_at: '2025-01-10T09:00:00Z'
  },
  {
    id: '20000000-0000-4000-8000-000000000009',
    owner_id: SEED_HOMEOWNER_ID,
    title: 'Corporate-grade flat in Banani',
    kind: 'rent',
    property_type: 'apartment',
    price_bdt: 85_000,
    area: 'Banani',
    address: 'Road 11, Banani',
    beds: 3,
    baths: 3,
    size_sqft: 1500,
    description: 'High-floor corporate flat with skyline views and concierge service.',
    amenities: ['lift', 'generator', 'parking', 'security', 'central ac', 'gym'],
    lat: 23.7947,
    lng: 90.4076,
    status: 'published',
    created_at: '2025-01-11T09:00:00Z'
  },
  {
    id: '20000000-0000-4000-8000-000000000010',
    owner_id: SEED_HOMEOWNER2_ID,
    title: 'Cozy studio for sale in Banani',
    kind: 'sale',
    property_type: 'studio',
    price_bdt: 7_200_000,
    area: 'Banani',
    address: 'Road 7, Banani',
    beds: 1,
    baths: 1,
    size_sqft: 550,
    description: 'Compact, move-in-ready studio close to Banani 11 restaurants.',
    amenities: ['lift', 'furnished', 'security', 'water supply'],
    lat: 23.7927,
    lng: 90.4056,
    status: 'published',
    created_at: '2025-01-12T09:00:00Z'
  },
  {
    id: '20000000-0000-4000-8000-000000000011',
    owner_id: SEED_HOMEOWNER2_ID,
    title: 'Budget-friendly shared room in Mohammadpur',
    kind: 'rent',
    property_type: 'room',
    price_bdt: 18_000,
    area: 'Mohammadpur',
    address: 'Town Hall Road, Mohammadpur',
    beds: 1,
    baths: 1,
    size_sqft: 300,
    description: 'Clean shared room with attached bath, walking distance to schools.',
    amenities: ['generator', 'water supply'],
    lat: 23.7666,
    lng: 90.3597,
    status: 'published',
    created_at: '2025-01-13T09:00:00Z'
  },
  {
    id: '20000000-0000-4000-8000-000000000012',
    owner_id: SEED_HOMEOWNER_ID,
    title: 'Two-bedroom apartment in Mohammadpur Town Hall',
    kind: 'sale',
    property_type: 'apartment',
    price_bdt: 12_000_000,
    area: 'Mohammadpur',
    address: 'Town Hall, Mohammadpur',
    beds: 2,
    baths: 2,
    size_sqft: 1000,
    description: 'Sunlit corner unit with two balconies in the heart of Mohammadpur.',
    amenities: ['lift', 'generator', 'parking', 'balcony'],
    lat: 23.7646,
    lng: 90.3577,
    status: 'pending',
    created_at: '2025-01-14T09:00:00Z'
  }
];

/** Builds the seed records (users + listings) exactly like the Rust seed. */
export function seedRecords(): { users: UserRecord[]; listings: ListingRecord[] } {
  const users: UserRecord[] = SEED_USERS.map((u, index) => ({
    id: u.id,
    phone: u.phone,
    name: u.name,
    roles: [u.role],
    verified: true,
    created_at: `2025-01-0${index + 1}T08:00:00Z`
  }));
  const listings: ListingRecord[] = SEED_LISTINGS.map((l, index) => ({
    id: l.id,
    owner_id: l.owner_id,
    title: l.title,
    kind: l.kind,
    property_type: l.property_type,
    price_bdt: l.price_bdt,
    area: l.area,
    address: l.address,
    beds: l.beds,
    baths: l.baths,
    size_sqft: l.size_sqft,
    description: l.description,
    amenities: [...l.amenities],
    images: photos(index * 2, 3),
    lat: l.lat,
    lng: l.lng,
    status: l.status,
    featured: false,
    promoted_until: null,
    created_at: l.created_at,
    updated_at: l.created_at
  }));
  return { users, listings };
}
