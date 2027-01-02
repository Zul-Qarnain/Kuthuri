import { describe, expect, it } from 'vitest';
import { postgresPoolConfig } from '../src/db/connection';
import { listingRecord, listingValues } from '../src/db/postgres-store';
import type { ListingRecord } from '../src/store';

const record: ListingRecord = {
  id: 'listing-1',
  owner_id: 'owner-1',
  title: 'Persistent listing',
  kind: 'rent',
  property_type: 'apartment',
  price_bdt: 45000,
  area: 'Dhanmondi',
  address: null,
  beds: 2,
  baths: 2,
  size_sqft: 1050,
  description: 'A persistent listing.',
  amenities: ['lift', 'parking'],
  images: ['https://example.com/image.jpg'],
  lat: 23.7471,
  lng: 90.3752,
  status: 'published',
  created_at: '2025-01-03T09:00:00Z',
  updated_at: '2025-01-03T09:00:00Z'
};

describe('Postgres repository mapping', () => {
  it('maps database columns and JSON fields back to the wire record', () => {
    const mapped = listingRecord({
      ...listingValues(record),
      amenities_json: JSON.stringify(record.amenities),
      images_json: record.images
    } as never);
    expect(mapped).toEqual(record);
  });

  it('maps JSONB insert values without changing the API field names', () => {
    const values = listingValues(record);
    expect(values).toMatchObject({
      id: record.id,
      owner_id: record.owner_id,
      price_bdt: record.price_bdt,
      amenities_json: record.amenities,
      images_json: record.images
    });
    expect(values).not.toHaveProperty('amenities');
    expect(values).not.toHaveProperty('images');
  });
});

describe('Postgres connection configuration', () => {
  it('disables SSL for a local Docker URL', () => {
    const config = postgresPoolConfig('postgresql://kuthuri:password@127.0.0.1:5432/kuthuri');
    expect(config.ssl).toBeUndefined();
    expect(config.connectionString).toContain('127.0.0.1:5432');
  });

  it('enables SSL for managed URLs and sslmode=require', () => {
    expect(
      postgresPoolConfig('postgresql://user:pass@db.neon.tech/kuthuri').ssl
    ).toEqual({ rejectUnauthorized: false });
    expect(
      postgresPoolConfig('postgresql://user:pass@db.example.com/kuthuri?sslmode=require').ssl
    ).toEqual({ rejectUnauthorized: false });
  });

  it('honors sslmode=disable for a managed host', () => {
    expect(
      postgresPoolConfig('postgresql://user:pass@db.neon.tech/kuthuri?sslmode=disable').ssl
    ).toBeUndefined();
  });
});
