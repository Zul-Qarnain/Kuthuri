import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { haversineKm } from '../src/domain';
import { createStore } from '../src/store';

const LISTING_ID = '20000000-0000-4000-8000-000000000001';
const EXACT_LOCATION = { lat: 23.7471, lng: 90.3752 };
const CUSTOMER_PHONE = '+8801700000001';
const HOMEOWNER_PHONE = '+8801700000002';
const ADMIN_PHONE = '+8801700000003';

type TestApp = Awaited<ReturnType<typeof buildApp>>;

async function makeApp(locationSalt = 'test-location-salt'): Promise<TestApp> {
  return buildApp({
    env: {
      KUTHURI_DEV_OTP: '1',
      KUTHURI_JWT_SECRET: 'test-secret',
      KUTHURI_LOCATION_SALT: locationSalt
    },
    store: await createStore()
  });
}

async function req(
  app: TestApp,
  method: string,
  path: string,
  options: { body?: unknown; token?: string } = {}
): Promise<Response> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.token) headers['Authorization'] = `Bearer ${options.token}`;
  return app.request(`/api/v1${path}`, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body)
  });
}

async function login(app: TestApp, phone: string) {
  const requested = await req(app, 'POST', '/auth/otp/request', { body: { phone } });
  const { dev_code: code } = (await requested.json()) as { dev_code: string };
  const verified = await req(app, 'POST', '/auth/otp/verify', { body: { phone, code } });
  return (await verified.json()) as { access_token: string };
}

async function listing(app: TestApp, token?: string): Promise<{ lat: number | null; lng: number | null }> {
  const response = await req(app, 'GET', `/listings/${LISTING_ID}`, { token });
  expect(response.status).toBe(200);
  return (await response.json()) as { lat: number | null; lng: number | null };
}

function expectApproximate(location: { lat: number | null; lng: number | null }): void {
  expect(location.lat).toBeTypeOf('number');
  expect(location.lng).toBeTypeOf('number');
  expect(location.lat).not.toBe(EXACT_LOCATION.lat);
  expect(location.lng).not.toBe(EXACT_LOCATION.lng);
  const distanceMetres = haversineKm(
    EXACT_LOCATION.lat,
    EXACT_LOCATION.lng,
    location.lat!,
    location.lng!
  ) * 1000;
  expect(distanceMetres).toBeGreaterThanOrEqual(299);
  expect(distanceMetres).toBeLessThanOrEqual(501);
}

describe('listing location privacy', () => {
  it('approximates public list and detail coordinates deterministically', async () => {
    const app = await makeApp();
    const first = await listing(app);
    const second = await listing(app);
    expectApproximate(first);
    expect(second).toEqual(first);

    const response = await req(app, 'GET', '/listings');
    const body = (await response.json()) as {
      items: Array<{ id: string; lat: number | null; lng: number | null }>;
    };
    expect(body.items.find((item) => item.id === LISTING_ID)).toMatchObject(first);
  });

  it('uses the server location salt instead of a public reversible offset', async () => {
    const firstApp = await makeApp('first-server-salt');
    const secondApp = await makeApp('second-server-salt');
    const first = await listing(firstApp);
    const second = await listing(secondApp);
    expectApproximate(first);
    expectApproximate(second);
    expect(second).not.toEqual(first);
  });

  it('keeps exact coordinates for the owner and admin but approximates customers and favorites', async () => {
    const app = await makeApp();
    const owner = await login(app, HOMEOWNER_PHONE);
    const customer = await login(app, CUSTOMER_PHONE);
    const admin = await login(app, ADMIN_PHONE);

    expect(await listing(app, owner.access_token)).toMatchObject(EXACT_LOCATION);
    expect(await listing(app, admin.access_token)).toMatchObject(EXACT_LOCATION);
    expectApproximate(await listing(app, customer.access_token));

    const added = await req(app, 'POST', `/favorites/${LISTING_ID}`, {
      token: customer.access_token
    });
    expect(added.status).toBe(200);
    const favorites = await req(app, 'GET', '/favorites', { token: customer.access_token });
    const body = (await favorites.json()) as {
      items: Array<{ id: string; lat: number | null; lng: number | null }>;
    };
    expectApproximate(body.items.find((item) => item.id === LISTING_ID)!);
  });

  it('preserves null coordinates through owner and public responses', async () => {
    const app = await makeApp();
    const owner = await login(app, HOMEOWNER_PHONE);
    const admin = await login(app, ADMIN_PHONE);
    const created = await req(app, 'POST', '/listings', {
      token: owner.access_token,
      body: {
        title: 'Location privacy test home',
        kind: 'rent',
        property_type: 'apartment',
        price_bdt: 25000,
        area: 'Dhanmondi',
        address: 'Road 1, Dhanmondi',
        beds: 2,
        baths: 1,
        size_sqft: 900,
        description: 'A listing used to verify nullable public coordinates.',
        amenities: [],
        images: [],
        lat: null,
        lng: null
      }
    });
    expect(created.status).toBe(201);
    const createdBody = (await created.json()) as { id: string; lat: number | null; lng: number | null };
    expect(createdBody).toMatchObject({ lat: null, lng: null });

    const approved = await req(app, 'POST', `/admin/listings/${createdBody.id}/approve`, {
      token: admin.access_token
    });
    expect(approved.status).toBe(200);
    const publicResponse = await req(app, 'GET', `/listings/${createdBody.id}`);
    expect(publicResponse.status).toBe(200);
    expect(await publicResponse.json()).toMatchObject({ lat: null, lng: null });
  });
});
