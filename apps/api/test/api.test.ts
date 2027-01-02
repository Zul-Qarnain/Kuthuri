/**
 * Vitest suite for the Kuthuri Hono API (apps/api).
 *
 * Every test builds a fresh app + freshly seeded InMemoryStore via
 * buildApp({ env, store }) and drives it with the Hono app.request test
 * client. Errors are asserted against the exact Rust-compatible wire shape
 * `{ error: { code, message } }`.
 */

import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { createStore } from '../src/store';

// --- Seed constants (src/seed.ts) -------------------------------------------

const CUSTOMER_PHONE = '+8801700000001';
const HOMEOWNER_PHONE = '+8801700000002';
const ADMIN_PHONE = '+8801700000003';
const HOMEOWNER2_PHONE = '+8801700000004';

const CUSTOMER_ID = '10000000-0000-4000-8000-000000000001';
const HOMEOWNER_ID = '10000000-0000-4000-8000-000000000002';
const ADMIN_ID = '10000000-0000-4000-8000-000000000003';

// Published listings
const LISTING_1 = '20000000-0000-4000-8000-000000000001'; // rent apartment, Dhanmondi, owner: homeowner
// Pending listings
const PENDING_LISTING_8 = '20000000-0000-4000-8000-000000000008';
const PENDING_LISTING_12 = '20000000-0000-4000-8000-000000000012';

const VALID_NEW_LISTING = {
  title: 'Test pending listing in Gulshan',
  kind: 'rent',
  property_type: 'apartment',
  price_bdt: 30000,
  area: 'Gulshan',
  address: 'Road 1, Gulshan',
  beds: 2,
  baths: 2,
  size_sqft: 900,
  description: 'A test listing created by the vitest suite.',
  amenities: ['lift', 'parking'],
  images: ['https://example.com/photo.jpg'],
  lat: 23.7925,
  lng: 90.4078
};

// --- Helpers -----------------------------------------------------------------

type TestApp = Awaited<ReturnType<typeof buildApp>>;

async function makeApp(): Promise<TestApp> {
  return buildApp({
    env: { KUTHURI_DEV_OTP: '1', KUTHURI_JWT_SECRET: 'test-secret' },
    store: await createStore()
  });
}

function req(
  app: TestApp,
  method: string,
  path: string,
  opts: { body?: unknown; token?: string } = {}
): Promise<Response> {
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (opts.token) headers['Authorization'] = `Bearer ${opts.token}`;
  // Hono's app.request may return a Response directly or a Promise of one.
  return Promise.resolve(
    app.request(`/api/v1${path}`, {
      method,
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined
    })
  );
}

interface LoginResult {
  access_token: string;
  refresh_token: string;
  user: {
    id: string;
    phone: string;
    name: string;
    roles: string[];
    verified: boolean;
  };
}

/** Full OTP flow against a seeded demo phone; returns tokens + user DTO. */
async function login(app: TestApp, phone: string, role?: string): Promise<LoginResult> {
  const requestRes = await req(app, 'POST', '/auth/otp/request', { body: { phone } });
  expect(requestRes.status).toBe(200);
  const requestBody = (await requestRes.json()) as { dev_code: string };
  expect(requestBody.dev_code).toMatch(/^\d{6}$/);
  const verifyRes = await req(app, 'POST', '/auth/otp/verify', {
    body: { phone, code: requestBody.dev_code, ...(role ? { role } : {}) }
  });
  expect(verifyRes.status).toBe(200);
  return (await verifyRes.json()) as LoginResult;
}

/** Asserts the exact `{ error: { code, message } }` Rust-compatible shape. */
async function expectApiError(
  res: Response,
  status: number,
  code: string,
  messageContains?: string
): Promise<void> {
  expect(res.status).toBe(status);
  const body = (await res.json()) as { error?: { code?: string; message?: string } };
  expect(Object.keys(body)).toEqual(['error']);
  expect(Object.keys(body.error ?? {}).sort()).toEqual(['code', 'message']);
  expect(body.error?.code).toBe(code);
  expect(typeof body.error?.message).toBe('string');
  if (messageContains !== undefined) {
    expect(body.error?.message).toContain(messageContains);
  }
}

// --- Auth: OTP request / verify / me -----------------------------------------

describe('auth: OTP request/verify and /me', () => {
  it('requests an OTP and returns dev_code when dev OTP is enabled', async () => {
    const app = await makeApp();
    // National format is normalized to +8801...
    const res = await req(app, 'POST', '/auth/otp/request', { body: { phone: '01712345678' } });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { sent: boolean; dev_code: string };
    expect(body.sent).toBe(true);
    expect(body.dev_code).toMatch(/^\d{6}$/);
  });

  it('rejects a missing or invalid phone with validation_error', async () => {
    const app = await makeApp();
    await expectApiError(
      await req(app, 'POST', '/auth/otp/request', { body: {} }),
      400,
      'validation_error',
      'phone is required'
    );
    await expectApiError(
      await req(app, 'POST', '/auth/otp/request', { body: { phone: 'not-a-phone' } }),
      400,
      'validation_error',
      'invalid phone number'
    );
  });

  it('rate limits after 5 OTP requests per phone', async () => {
    const app = await makeApp();
    for (let i = 0; i < 5; i++) {
      const res = await req(app, 'POST', '/auth/otp/request', {
        body: { phone: CUSTOMER_PHONE }
      });
      expect(res.status).toBe(200);
    }
    await expectApiError(
      await req(app, 'POST', '/auth/otp/request', { body: { phone: CUSTOMER_PHONE } }),
      429,
      'rate_limited',
      'too many OTP requests'
    );
  });

  it('verifies an OTP, creates a user and returns tokens', async () => {
    const app = await makeApp();
    const requestRes = await req(app, 'POST', '/auth/otp/request', {
      body: { phone: '01812345678' }
    });
    const { dev_code } = (await requestRes.json()) as { dev_code: string };

    const verifyRes = await req(app, 'POST', '/auth/otp/verify', {
      body: { phone: '01812345678', code: dev_code, name: 'Test User', role: 'homeowner' }
    });
    expect(verifyRes.status).toBe(200);
    const body = (await verifyRes.json()) as LoginResult;
    expect(body.access_token).toBeTypeOf('string');
    expect(body.refresh_token).toBeTypeOf('string');
    expect(body.user.phone).toBe('+8801812345678');
    expect(body.user.name).toBe('Test User');
    expect(body.user.roles).toEqual(['homeowner']);
    expect(body.user.verified).toBe(true);
  });

  it('logs in a seeded user via OTP and /me returns the user DTO', async () => {
    const app = await makeApp();
    const { access_token, user } = await login(app, CUSTOMER_PHONE);
    expect(user.id).toBe(CUSTOMER_ID);
    expect(user.roles).toEqual(['customer']);

    const meRes = await req(app, 'GET', '/me', { token: access_token });
    expect(meRes.status).toBe(200);
    const me = (await meRes.json()) as LoginResult['user'];
    expect(me).toEqual({
      id: CUSTOMER_ID,
      phone: CUSTOMER_PHONE,
      name: 'Arif Rahman',
      roles: ['customer'],
      verified: true
    });
  });

  it('rejects /me without a token or with a bad token', async () => {
    const app = await makeApp();
    await expectApiError(await req(app, 'GET', '/me'), 401, 'unauthorized', 'missing bearer token');
    await expectApiError(
      await req(app, 'GET', '/me', { token: 'garbage.token.value' }),
      401,
      'unauthorized',
      'invalid or expired access token'
    );
  });

  it('rejects verify with no requested OTP, a wrong code, or a consumed code', async () => {
    const app = await makeApp();
    // No OTP requested for this phone.
    await expectApiError(
      await req(app, 'POST', '/auth/otp/verify', { body: { phone: '+8801799999999', code: '123456' } }),
      400,
      'invalid_otp',
      'no OTP requested'
    );

    const requestRes = await req(app, 'POST', '/auth/otp/request', {
      body: { phone: '+8801799999999' }
    });
    const { dev_code } = (await requestRes.json()) as { dev_code: string };

    // Wrong code.
    await expectApiError(
      await req(app, 'POST', '/auth/otp/verify', {
        body: { phone: '+8801799999999', code: dev_code === '000000' ? '000001' : '000000' }
      }),
      400,
      'invalid_otp',
      'incorrect OTP code'
    );

    // Correct code works (wrong attempt does not lock out before max attempts).
    const okRes = await req(app, 'POST', '/auth/otp/verify', {
      body: { phone: '+8801799999999', code: dev_code }
    });
    expect(okRes.status).toBe(200);

    // OTP is consumed: a second verify fails.
    await expectApiError(
      await req(app, 'POST', '/auth/otp/verify', {
        body: { phone: '+8801799999999', code: dev_code }
      }),
      400,
      'invalid_otp',
      'no OTP requested'
    );
  });

  it('validates name for existing users without consuming the OTP', async () => {
    const app = await makeApp();
    const requestRes = await req(app, 'POST', '/auth/otp/request', {
      body: { phone: CUSTOMER_PHONE }
    });
    const { dev_code } = (await requestRes.json()) as { dev_code: string };
    await expectApiError(
      await req(app, 'POST', '/auth/otp/verify', {
        body: { phone: CUSTOMER_PHONE, code: dev_code, name: 123 }
      }),
      400,
      'validation_error',
      'name must be a string'
    );
    const okRes = await req(app, 'POST', '/auth/otp/verify', {
      body: { phone: CUSTOMER_PHONE, code: dev_code }
    });
    expect(okRes.status).toBe(200);
  });

  it('refuses to grant the admin role via OTP', async () => {
    const app = await makeApp();
    const requestRes = await req(app, 'POST', '/auth/otp/request', {
      body: { phone: '+8801799999999' }
    });
    const { dev_code } = (await requestRes.json()) as { dev_code: string };
    await expectApiError(
      await req(app, 'POST', '/auth/otp/verify', {
        body: { phone: '+8801799999999', code: dev_code, role: 'admin' }
      }),
      400,
      'validation_error',
      "role 'admin' cannot be requested via OTP"
    );
    await expectApiError(
      await req(app, 'POST', '/auth/otp/verify', {
        body: { phone: '+8801799999999', code: dev_code, role: 'superuser' }
      }),
      400,
      'validation_error',
      'unknown role: superuser'
    );
  });
});

// --- Auth: refresh rotation ---------------------------------------------------

describe('auth: refresh token rotation and reuse rejection', () => {
  it('rotates the refresh token and rejects reuse of the old one', async () => {
    const app = await makeApp();
    const { refresh_token: first } = await login(app, CUSTOMER_PHONE);

    const rotateRes = await req(app, 'POST', '/auth/refresh', {
      body: { refresh_token: first }
    });
    expect(rotateRes.status).toBe(200);
    const rotated = (await rotateRes.json()) as { access_token: string; refresh_token: string };
    expect(rotated.access_token).toBeTypeOf('string');
    expect(rotated.refresh_token).toBeTypeOf('string');
    expect(rotated.refresh_token).not.toBe(first);

    // Reuse of the rotated (revoked) token is rejected.
    await expectApiError(
      await req(app, 'POST', '/auth/refresh', { body: { refresh_token: first } }),
      401,
      'unauthorized',
      'refresh token already used'
    );

    // The new token still works (rotation chain).
    const second = await req(app, 'POST', '/auth/refresh', {
      body: { refresh_token: rotated.refresh_token }
    });
    expect(second.status).toBe(200);
  });

  it('rejects invalid or missing refresh tokens', async () => {
    const app = await makeApp();
    await expectApiError(
      await req(app, 'POST', '/auth/refresh', { body: { refresh_token: 'nope' } }),
      401,
      'unauthorized',
      'invalid refresh token'
    );
    await expectApiError(
      await req(app, 'POST', '/auth/refresh', { body: {} }),
      400,
      'validation_error',
      'refresh_token is required'
    );
  });
});

// --- Listings: creation permissions and moderation flow ------------------------

describe('listings: creation permissions', () => {
  it('returns 403 when a customer tries to create a listing', async () => {
    const app = await makeApp();
    const { access_token } = await login(app, CUSTOMER_PHONE);
    await expectApiError(
      await req(app, 'POST', '/listings', { body: VALID_NEW_LISTING, token: access_token }),
      403,
      'forbidden',
      'only homeowners or admins can create listings'
    );
    await expectApiError(
      await req(app, 'GET', '/me/listings', { token: access_token }),
      403,
      'forbidden',
      'only homeowners or admins have listings'
    );
  });

  it('rejects unauthenticated listing creation', async () => {
    const app = await makeApp();
    await expectApiError(
      await req(app, 'POST', '/listings', { body: VALID_NEW_LISTING }),
      401,
      'unauthorized'
    );
  });

  it('validates the create-listing payload', async () => {
    const app = await makeApp();
    const { access_token } = await login(app, HOMEOWNER_PHONE);
    const res = await req(app, 'POST', '/listings', {
      body: { ...VALID_NEW_LISTING, title: 'abc', kind: 'bogus', price_bdt: 0 },
      token: access_token
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: { code: string; message: string } };
    expect(body.error.code).toBe('validation_error');
    expect(body.error.message).toContain('title: must be 5..=120 characters, got 3');
    expect(body.error.message).toContain('kind: unknown listing kind: bogus');
    expect(body.error.message).toContain('price_bdt: must be greater than 0');
  });

  it('rejects a zero price when patching a listing', async () => {
    const app = await makeApp();
    const { access_token } = await login(app, HOMEOWNER_PHONE);
    await expectApiError(
      await req(app, 'PATCH', `/listings/${LISTING_1}`, {
        body: { price_bdt: 0 },
        token: access_token
      }),
      400,
      'validation_error',
      'price_bdt: must be greater than 0'
    );
  });
});

describe('listings: homeowner creates pending, admin approves, public search finds it', () => {
  it('runs the full pending -> published -> searchable flow', async () => {
    const app = await makeApp();

    // Homeowner creates a listing; it starts as pending.
    const homeowner = await login(app, HOMEOWNER_PHONE);
    const createRes = await req(app, 'POST', '/listings', {
      body: VALID_NEW_LISTING,
      token: homeowner.access_token
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      id: string;
      status: string;
      owner: { id: string };
    };
    expect(created.status).toBe('pending');
    expect(created.owner.id).toBe(HOMEOWNER_ID);
    const listingId = created.id;

    // Public search does not include pending listings.
    const searchRes = await req(app, 'GET', '/listings');
    const search = (await searchRes.json()) as { items: { id: string }[]; total: number };
    expect(search.total).toBe(10); // 12 seeded minus 2 pending
    expect(search.items.map((l) => l.id)).not.toContain(listingId);

    // Anonymous users cannot see the pending listing (404, not 403).
    await expectApiError(
      await req(app, 'GET', `/listings/${listingId}`),
      404,
      'not_found',
      'listing not found'
    );
    // ...but its owner can.
    const ownerView = await req(app, 'GET', `/listings/${listingId}`, {
      token: homeowner.access_token
    });
    expect(ownerView.status).toBe(200);

    // Admin approves it.
    const admin = await login(app, ADMIN_PHONE);
    const approveRes = await req(app, 'POST', `/admin/listings/${listingId}/approve`, {
      token: admin.access_token
    });
    expect(approveRes.status).toBe(200);
    const approved = (await approveRes.json()) as { status: string };
    expect(approved.status).toBe('published');

    // Now the public search finds it and anonymous users can view it.
    const foundRes = await req(app, 'GET', '/listings?q=gulshan');
    const found = (await foundRes.json()) as { items: { id: string }[]; total: number };
    expect(found.total).toBe(1);
    expect(found.items[0]?.id).toBe(listingId);

    const publicView = await req(app, 'GET', `/listings/${listingId}`);
    expect(publicView.status).toBe(200);
  });
});

// --- Search filters and validation ---------------------------------------------

describe('search: filters and validation', () => {
  it('lists published listings with default pagination', async () => {
    const app = await makeApp();
    const res = await req(app, 'GET', '/listings');
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      items: unknown[];
      total: number;
      page: number;
      per_page: number;
    };
    expect(body.total).toBe(10);
    expect(body.items).toHaveLength(10);
    expect(body.page).toBe(1);
    expect(body.per_page).toBe(20);
  });

  it('filters by kind, area, text, price, beds and property type', async () => {
    const app = await makeApp();
    const total = async (query: string): Promise<number> => {
      const res = await req(app, 'GET', `/listings?${query}`);
      expect(res.status).toBe(200);
      return ((await res.json()) as { total: number }).total;
    };
    expect(await total('kind=rent')).toBe(6);
    expect(await total('kind=sale')).toBe(4);
    expect(await total('area=mirpur')).toBe(2);
    expect(await total('q=duplex')).toBe(1);
    expect(await total('min_price=20000&max_price=50000')).toBe(3);
    expect(await total('beds=3')).toBe(4);
    expect(await total('property_type=studio')).toBe(2);
  });

  it('paginates and clamps per_page to 50', async () => {
    const app = await makeApp();
    const page2 = (await (
      await req(app, 'GET', '/listings?page=2&per_page=5')
    ).json()) as { items: unknown[]; total: number; page: number; per_page: number };
    expect(page2.total).toBe(10);
    expect(page2.items).toHaveLength(5);
    expect(page2.page).toBe(2);
    expect(page2.per_page).toBe(5);

    const clamped = (await (
      await req(app, 'GET', '/listings?per_page=1000')
    ).json()) as { per_page: number };
    expect(clamped.per_page).toBe(50);
  });

  it('filters geo within a radius', async () => {
    const app = await makeApp();
    // Listing 001 sits exactly at these coordinates; everything else is > 0.1 km away.
    const res = await req(app, 'GET', '/listings?lat=23.7471&lng=90.3752&radius_km=0.1');
    expect(res.status).toBe(200);
    const body = (await res.json()) as { items: { id: string }[]; total: number };
    expect(body.total).toBe(1);
    expect(body.items[0]?.id).toBe(LISTING_1);
  });

  it('rejects invalid search filters with validation_error', async () => {
    const app = await makeApp();
    const cases: Array<[string, string]> = [
      [
        'kind=bogus',
        'Failed to deserialize query string: kind: unknown variant `bogus`, expected `rent` or `sale`'
      ],
      ['kind=', 'Failed to deserialize query string: kind: unknown variant ``'],
      [
        'property_type=bogus',
        'Failed to deserialize query string: property_type: unknown variant `bogus`'
      ],
      ['property_type=', 'Failed to deserialize query string: property_type: unknown variant ``'],
      ['min_price=100&max_price=50', 'min_price must be <= max_price'],
      ['lat=23.7', 'lat, lng and radius_km must be provided together'],
      ['page=0', 'page must be >= 1'],
      ['page=', 'Failed to deserialize query string: page: cannot parse integer from empty string'],
      ['per_page=abc', 'Failed to deserialize query string: per_page: invalid digit found in string'],
      ['lat=abc', 'Failed to deserialize query string: lat: invalid float literal'],
      ['lat=', 'Failed to deserialize query string: lat: cannot parse float from empty string'],
      ['lat=23.7&lng=90.3&radius_km=600', 'radius_km must be in (0, 500]']
    ];
    for (const [query, message] of cases) {
      await expectApiError(
        await req(app, 'GET', `/listings?${query}`),
        400,
        'validation_error',
        message
      );
    }
  });
});

// --- Favorites ------------------------------------------------------------------

describe('favorites: add, list, remove', () => {
  it('adds, lists and removes a favorite', async () => {
    const app = await makeApp();
    const { access_token } = await login(app, CUSTOMER_PHONE);

    const addRes = await req(app, 'POST', `/favorites/${LISTING_1}`, { token: access_token });
    expect(addRes.status).toBe(200);
    expect(await addRes.json()).toEqual({ favorited: true });

    // Idempotent re-add.
    const readdRes = await req(app, 'POST', `/favorites/${LISTING_1}`, { token: access_token });
    expect(readdRes.status).toBe(200);

    const listRes = await req(app, 'GET', '/favorites', { token: access_token });
    const list = (await listRes.json()) as { items: { id: string }[] };
    expect(list.items.map((l) => l.id)).toEqual([LISTING_1]);

    const removeRes = await req(app, 'DELETE', `/favorites/${LISTING_1}`, {
      token: access_token
    });
    expect(removeRes.status).toBe(200);
    expect(await removeRes.json()).toEqual({ favorited: false });

    const emptyRes = await req(app, 'GET', '/favorites', { token: access_token });
    expect(((await emptyRes.json()) as { items: unknown[] }).items).toEqual([]);
  });

  it('rejects favoriting a nonexistent listing and requires auth', async () => {
    const app = await makeApp();
    const { access_token } = await login(app, CUSTOMER_PHONE);
    await expectApiError(
      await req(app, 'POST', '/favorites/99999999-0000-4000-8000-000000000099', {
        token: access_token
      }),
      404,
      'not_found',
      'listing not found'
    );
    await expectApiError(await req(app, 'GET', '/favorites'), 401, 'unauthorized');
  });
});

// --- Viewings -------------------------------------------------------------------

describe('viewings: create and list', () => {
  it('creates a viewing and lists it for customer and owner', async () => {
    const app = await makeApp();
    const customer = await login(app, CUSTOMER_PHONE);

    const createRes = await req(app, 'POST', `/listings/${LISTING_1}/viewings`, {
      body: { preferred_at: '2025-06-01T10:00:00Z', message: 'Can I visit?' },
      token: customer.access_token
    });
    expect(createRes.status).toBe(201);
    const viewing = (await createRes.json()) as {
      listing_id: string;
      customer_id: string;
      preferred_at: string;
      status: string;
    };
    expect(viewing.listing_id).toBe(LISTING_1);
    expect(viewing.customer_id).toBe(CUSTOMER_ID);
    expect(viewing.preferred_at).toBe('2025-06-01T10:00:00Z');
    expect(viewing.status).toBe('requested');

    // Customer sees it as the customer.
    const asCustomer = (await (
      await req(app, 'GET', '/viewings', { token: customer.access_token })
    ).json()) as {
      items: {
        role_in_viewing: string;
        listing_title: string;
        counterpart_name: string;
      }[];
    };
    expect(asCustomer.items).toHaveLength(1);
    expect(asCustomer.items[0]).toMatchObject({
      role_in_viewing: 'customer',
      listing_title: 'Spacious 2-bedroom apartment in Dhanmondi',
      counterpart_name: 'Sharmin Akter'
    });

    // The listing owner sees it as the owner.
    const homeowner = await login(app, HOMEOWNER_PHONE);
    const asOwner = (await (
      await req(app, 'GET', '/viewings', { token: homeowner.access_token })
    ).json()) as { items: { role_in_viewing: string; counterpart_name: string }[] };
    expect(asOwner.items).toHaveLength(1);
    expect(asOwner.items[0]).toMatchObject({
      role_in_viewing: 'owner',
      counterpart_name: 'Arif Rahman'
    });
  });

  it('validates preferred_at and hides non-published listings', async () => {
    const app = await makeApp();
    const customer = await login(app, CUSTOMER_PHONE);

    await expectApiError(
      await req(app, 'POST', `/listings/${LISTING_1}/viewings`, {
        body: { preferred_at: 'not-a-date' },
        token: customer.access_token
      }),
      400,
      'validation_error',
      'preferred_at must be an RFC3339 timestamp'
    );

    // Pending listing: not viewable by a non-owner.
    await expectApiError(
      await req(app, 'POST', `/listings/${PENDING_LISTING_8}/viewings`, {
        body: { preferred_at: '2025-06-01T10:00:00Z' },
        token: customer.access_token
      }),
      404,
      'not_found',
      'listing not found'
    );

    await expectApiError(await req(app, 'GET', '/viewings'), 401, 'unauthorized');
  });
});

// --- Conversations ---------------------------------------------------------------

describe('conversations: create/reuse, messages, participants', () => {
  it('creates or reuses a conversation and exchanges messages', async () => {
    const app = await makeApp();
    const customer = await login(app, CUSTOMER_PHONE);
    const homeowner = await login(app, HOMEOWNER_PHONE);

    // Create.
    const createRes = await req(app, 'POST', '/conversations', {
      body: { listing_id: LISTING_1, message: 'Is this available?' },
      token: customer.access_token
    });
    expect(createRes.status).toBe(201);
    const conversation = (await createRes.json()) as {
      id: string;
      listing_id: string;
      customer_id: string;
      owner_id: string;
    };
    expect(conversation.listing_id).toBe(LISTING_1);
    expect(conversation.customer_id).toBe(CUSTOMER_ID);
    expect(conversation.owner_id).toBe(HOMEOWNER_ID);

    // Reuse: same listing + customer returns the existing conversation (200).
    const reuseRes = await req(app, 'POST', '/conversations', {
      body: { listing_id: LISTING_1, message: 'Any update?' },
      token: customer.access_token
    });
    expect(reuseRes.status).toBe(200);
    expect(((await reuseRes.json()) as { id: string }).id).toBe(conversation.id);

    // Owner replies.
    const replyRes = await req(app, 'POST', `/conversations/${conversation.id}/messages`, {
      body: { body: 'Yes, available.' },
      token: homeowner.access_token
    });
    expect(replyRes.status).toBe(201);

    // Participant lists messages in order.
    const messagesRes = await req(app, 'GET', `/conversations/${conversation.id}/messages`, {
      token: customer.access_token
    });
    expect(messagesRes.status).toBe(200);
    const messages = (await messagesRes.json()) as { items: { body: string; sender_id: string }[] };
    expect(messages.items.map((m) => m.body)).toEqual(['Is this available?', 'Any update?', 'Yes, available.']);
    expect(messages.items.map((m) => m.sender_id)).toEqual([
      CUSTOMER_ID,
      CUSTOMER_ID,
      HOMEOWNER_ID
    ]);

    // Conversation lists show counterpart and last message.
    const customerList = (await (
      await req(app, 'GET', '/conversations', { token: customer.access_token })
    ).json()) as {
      items: {
        counterpart_name: string;
        last_message: string;
        listing_title: string;
      }[];
    };
    expect(customerList.items).toHaveLength(1);
    expect(customerList.items[0]).toMatchObject({
      counterpart_name: 'Sharmin Akter',
      last_message: 'Yes, available.',
      listing_title: 'Spacious 2-bedroom apartment in Dhanmondi'
    });

    const ownerList = (await (
      await req(app, 'GET', '/conversations', { token: homeowner.access_token })
    ).json()) as { items: { counterpart_name: string }[] };
    expect(ownerList.items).toHaveLength(1);
    expect(ownerList.items[0]?.counterpart_name).toBe('Arif Rahman');
  });

  it('rejects non-participants with 403', async () => {
    const app = await makeApp();
    const customer = await login(app, CUSTOMER_PHONE);
    const outsider = await login(app, HOMEOWNER2_PHONE);

    const createRes = await req(app, 'POST', '/conversations', {
      body: { listing_id: LISTING_1, message: 'Hello' },
      token: customer.access_token
    });
    const conversation = (await createRes.json()) as { id: string };

    await expectApiError(
      await req(app, 'GET', `/conversations/${conversation.id}/messages`, {
        token: outsider.access_token
      }),
      403,
      'forbidden',
      'not a participant in this conversation'
    );
    await expectApiError(
      await req(app, 'POST', `/conversations/${conversation.id}/messages`, {
        body: { body: 'I am not involved' },
        token: outsider.access_token
      }),
      403,
      'forbidden',
      'not a participant in this conversation'
    );
  });

  it('validates conversation creation and message input', async () => {
    const app = await makeApp();
    const customer = await login(app, CUSTOMER_PHONE);
    const homeowner = await login(app, HOMEOWNER_PHONE);

    // Empty message.
    await expectApiError(
      await req(app, 'POST', '/conversations', {
        body: { listing_id: LISTING_1, message: '   ' },
        token: customer.access_token
      }),
      400,
      'validation_error',
      'message must not be empty'
    );
    // Nonexistent listing.
    await expectApiError(
      await req(app, 'POST', '/conversations', {
        body: { listing_id: '99999999-0000-4000-8000-000000000099', message: 'Hi' },
        token: customer.access_token
      }),
      404,
      'not_found',
      'listing not found'
    );
    // Own listing.
    await expectApiError(
      await req(app, 'POST', '/conversations', {
        body: { listing_id: LISTING_1, message: 'Hi' },
        token: homeowner.access_token
      }),
      400,
      'validation_error',
      'cannot start a conversation on your own listing'
    );

    // Empty message body on an existing conversation.
    const createRes = await req(app, 'POST', '/conversations', {
      body: { listing_id: LISTING_1, message: 'Hello' },
      token: customer.access_token
    });
    const conversation = (await createRes.json()) as { id: string };
    await expectApiError(
      await req(app, 'POST', `/conversations/${conversation.id}/messages`, {
        body: { body: '' },
        token: customer.access_token
      }),
      400,
      'validation_error',
      'message body must not be empty'
    );

    // Unknown conversation.
    await expectApiError(
      await req(app, 'GET', '/conversations/00000000-0000-4000-8000-000000000099/messages', {
        token: customer.access_token
      }),
      404,
      'not_found',
      'conversation not found'
    );
  });
});

// --- Admin -----------------------------------------------------------------------

describe('admin: stats and moderation', () => {
  it('returns stats for the seeded store', async () => {
    const app = await makeApp();
    const admin = await login(app, ADMIN_PHONE);
    const res = await req(app, 'GET', '/admin/stats', { token: admin.access_token });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      users: 4,
      listings_total: 12,
      listings_pending: 2,
      listings_published: 10,
      viewings: 0,
      conversations: 0
    });
  });

  it('rejects non-admin and anonymous callers', async () => {
    const app = await makeApp();
    const customer = await login(app, CUSTOMER_PHONE);
    await expectApiError(
      await req(app, 'GET', '/admin/stats', { token: customer.access_token }),
      403,
      'forbidden',
      'admin role required'
    );
    await expectApiError(await req(app, 'GET', '/admin/stats'), 401, 'unauthorized');
  });

  it('lists all listings with a status filter and validates it', async () => {
    const app = await makeApp();
    const admin = await login(app, ADMIN_PHONE);

    const pendingRes = await req(app, 'GET', '/admin/listings?status=pending', {
      token: admin.access_token
    });
    expect(pendingRes.status).toBe(200);
    const pending = (await pendingRes.json()) as { items: { id: string; status: string }[] };
    expect(pending.items.map((l) => l.id).sort()).toEqual(
      [PENDING_LISTING_8, PENDING_LISTING_12].sort()
    );
    expect(pending.items.every((l) => l.status === 'pending')).toBe(true);

    const allRes = await req(app, 'GET', '/admin/listings', { token: admin.access_token });
    expect(((await allRes.json()) as { items: unknown[] }).items).toHaveLength(12);

    await expectApiError(
      await req(app, 'GET', '/admin/listings?status=bogus', { token: admin.access_token }),
      400,
      'validation_error',
      'Failed to deserialize query string: status: unknown variant `bogus`'
    );
    await expectApiError(
      await req(app, 'GET', '/admin/listings?status=', { token: admin.access_token }),
      400,
      'validation_error',
      'Failed to deserialize query string: status: unknown variant ``'
    );
  });

  it('lists users', async () => {
    const app = await makeApp();
    const admin = await login(app, ADMIN_PHONE);
    const res = await req(app, 'GET', '/admin/users', { token: admin.access_token });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { items: { id: string; roles: string[] }[] };
    expect(body.items).toHaveLength(4);
    expect(body.items.map((u) => u.id)).toContain(ADMIN_ID);
  });

  it('approves and rejects pending listings, rejecting invalid transitions', async () => {
    const app = await makeApp();
    const admin = await login(app, ADMIN_PHONE);

    // Approve a pending listing.
    const approveRes = await req(app, 'POST', `/admin/listings/${PENDING_LISTING_8}/approve`, {
      token: admin.access_token
    });
    expect(approveRes.status).toBe(200);
    expect(((await approveRes.json()) as { status: string }).status).toBe('published');

    // Approving an already-published listing is an invalid transition.
    await expectApiError(
      await req(app, 'POST', `/admin/listings/${PENDING_LISTING_8}/approve`, {
        token: admin.access_token
      }),
      409,
      'conflict',
      'invalid listing status transition from published to published'
    );

    // Reject the other pending listing.
    const rejectRes = await req(app, 'POST', `/admin/listings/${PENDING_LISTING_12}/reject`, {
      token: admin.access_token
    });
    expect(rejectRes.status).toBe(200);
    expect(((await rejectRes.json()) as { status: string }).status).toBe('rejected');

    // Rejecting a rejected listing is invalid too.
    await expectApiError(
      await req(app, 'POST', `/admin/listings/${PENDING_LISTING_12}/reject`, {
        token: admin.access_token
      }),
      409,
      'conflict',
      'invalid listing status transition from rejected to rejected'
    );

    // Unknown listing.
    await expectApiError(
      await req(app, 'POST', '/admin/listings/99999999-0000-4000-8000-000000000099/approve', {
        token: admin.access_token
      }),
      404,
      'not_found',
      'listing not found'
    );
  });
});

describe('uploads routes', () => {
  it('uploads a local image and serves it back', async () => {
    const app = await makeApp();
    const { access_token } = await login(app, HOMEOWNER_PHONE);
    const form = new FormData();
    form.append('files', new File([new Uint8Array([1, 2, 3])], 'photo.png', { type: 'image/png' }));
    const res = await app.request('/api/v1/uploads/local', {
      method: 'POST',
      headers: { Authorization: `Bearer ${access_token}` },
      body: form
    });
    expect(res.status).toBe(201);
    const body = (await res.json()) as { items: { url: string }[] };
    expect(body.items).toHaveLength(1);
    const fileRes = await app.request(new URL(body.items[0]!.url).pathname);
    expect(fileRes.status).toBe(200);
    expect(fileRes.headers.get('content-type')).toBe('image/png');
    expect(fileRes.headers.get('x-content-type-options')).toBe('nosniff');
    expect(new Uint8Array(await fileRes.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
  });

  it('rejects invalid files and customers', async () => {
    const app = await makeApp();
    const homeowner = await login(app, HOMEOWNER_PHONE);
    const form = new FormData();
    form.append('files', new File(['not an image'], 'notes.txt', { type: 'text/plain' }));
    const invalid = await app.request('/api/v1/uploads/local', {
      method: 'POST',
      headers: { Authorization: `Bearer ${homeowner.access_token}` },
      body: form
    });
    await expectApiError(invalid, 400, 'validation_error', 'contentType');

    const customer = await login(app, CUSTOMER_PHONE);
    const forbidden = await app.request('/api/v1/uploads/local', {
      method: 'POST',
      headers: { Authorization: `Bearer ${customer.access_token}` },
      body: new FormData()
    });
    await expectApiError(forbidden, 403, 'forbidden', 'only homeowners or admins');
  });

  it('reports when R2 presigning is not configured', async () => {
    const app = await makeApp();
    const { access_token } = await login(app, HOMEOWNER_PHONE);
    const res = await req(app, 'POST', '/uploads/presign', {
      token: access_token,
      body: { files: [{ filename: 'photo.jpg', contentType: 'image/jpeg', size: 100 }] }
    });
    await expectApiError(res, 503, 'upload_unavailable', 'R2 upload storage is not configured');
  });
});

describe('web refresh cookie', () => {
  async function verifyForCookie(app: TestApp): Promise<Response> {
    const requestRes = await req(app, 'POST', '/auth/otp/request', {
      body: { phone: CUSTOMER_PHONE }
    });
    const { dev_code } = (await requestRes.json()) as { dev_code: string };
    return req(app, 'POST', '/auth/otp/verify', {
      body: { phone: CUSTOMER_PHONE, code: dev_code }
    });
  }

  it('sets an HttpOnly cookie while preserving the bearer JSON response', async () => {
    const app = await makeApp();
    const res = await verifyForCookie(app);
    expect(res.status).toBe(200);
    const cookie = res.headers.get('set-cookie');
    expect(cookie).toContain('kuthuri_refresh=');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain('Path=/api/v1/auth');
    const body = (await res.json()) as { refresh_token: string };
    expect(body.refresh_token).toBeTypeOf('string');
  });

  it('rotates a refresh token supplied only by the cookie', async () => {
    const app = await makeApp();
    const verifyRes = await verifyForCookie(app);
    const cookie = verifyRes.headers.get('set-cookie')!.split(';', 1)[0]!;
    const res = await app.request('/api/v1/auth/refresh', {
      method: 'POST',
      headers: { Cookie: cookie }
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('set-cookie')).toContain('kuthuri_refresh=');
    const body = (await res.json()) as { access_token: string; refresh_token: string };
    expect(body.access_token).toBeTypeOf('string');
    expect(body.refresh_token).toBeTypeOf('string');
  });

  it('supports Secure SameSite=None cookies for split-origin deployments', async () => {
    const app = await buildApp({
      env: {
        KUTHURI_DEV_OTP: '1',
        KUTHURI_JWT_SECRET: 'test-secret',
        COOKIE_SAMESITE: 'None'
      },
      store: await createStore()
    });
    const res = await verifyForCookie(app);
    const cookie = res.headers.get('set-cookie')!;
    expect(cookie).toContain('SameSite=None');
    expect(cookie).toContain('Secure');
  });

  it('rejects a malformed cookie without leaking a server error', async () => {
    const app = await makeApp();
    const res = await app.request('/api/v1/auth/refresh', {
      method: 'POST',
      headers: { Cookie: 'kuthuri_refresh=%E0%A4%A' }
    });
    await expectApiError(res, 400, 'validation_error', 'refresh_token is required');
  });
});

describe('CORS credentials and preflight review', () => {
  it('allows credentials for configured origins and rejects disallowed preflights', async () => {
    const app = await buildApp({
      env: {
        KUTHURI_JWT_SECRET: 'test-secret',
        KUTHURI_CORS_ORIGINS: 'https://web.example'
      },
      store: await createStore()
    });
    const allowed = await app.request('/api/v1/health', {
      headers: { Origin: 'https://web.example' }
    });
    expect(allowed.headers.get('access-control-allow-origin')).toBe('https://web.example');
    expect(allowed.headers.get('access-control-allow-credentials')).toBe('true');

    const disallowed = await app.request('/api/v1/health', {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://evil.example',
        'Access-Control-Request-Method': 'GET'
      }
    });
    expect(disallowed.status).toBe(403);
    expect(disallowed.headers.get('access-control-allow-origin')).toBeNull();
  });
});
