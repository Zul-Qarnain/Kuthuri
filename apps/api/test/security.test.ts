import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../src/app';
import { DEFAULT_JWT_SECRET, resolveConfig } from '../src/config';
import { createStore } from '../src/store';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('production security configuration', () => {
  it('fails fast for missing or default JWT secrets in production', () => {
    expect(() => resolveConfig({ NODE_ENV: 'production' })).toThrow(/KUTHURI_JWT_SECRET/);
    expect(() =>
      resolveConfig({ NODE_ENV: 'production', KUTHURI_JWT_SECRET: DEFAULT_JWT_SECRET })
    ).toThrow(/KUTHURI_JWT_SECRET/);
    expect(() =>
      resolveConfig({ NODE_ENV: 'production', KUTHURI_JWT_SECRET: 'strong-test-secret' })
    ).not.toThrow();
  });

  it('uses a separate location salt and rejects a default production salt', () => {
    const config = resolveConfig({
      NODE_ENV: 'production',
      KUTHURI_JWT_SECRET: 'strong-test-secret',
      KUTHURI_LOCATION_SALT: 'strong-location-salt'
    });
    expect(config.locationSalt).toBe('strong-location-salt');
    expect(() =>
      resolveConfig({
        NODE_ENV: 'production',
        KUTHURI_JWT_SECRET: 'strong-test-secret',
        KUTHURI_LOCATION_SALT: DEFAULT_JWT_SECRET
      })
    ).toThrow(/KUTHURI_LOCATION_SALT/);
    expect(
      resolveConfig({ KUTHURI_JWT_SECRET: 'test-secret' }).locationSalt
    ).toBe('test-secret');
  });

  it('keeps the development JWT warning without throwing', () => {
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(() => resolveConfig({ NODE_ENV: 'development' })).not.toThrow();
    expect(warning).toHaveBeenCalledWith(expect.stringContaining('warning: KUTHURI_JWT_SECRET'));
  });

  it('denies localhost CORS preflights in production and allows them in development', async () => {
    const production = await buildApp({
      env: { NODE_ENV: 'production', KUTHURI_JWT_SECRET: 'strong-test-secret' },
      store: await createStore()
    });
    const denied = await production.request('/api/v1/health', {
      method: 'OPTIONS',
      headers: {
        Origin: 'http://localhost:5173',
        'Access-Control-Request-Method': 'GET'
      }
    });
    expect(denied.status).toBe(403);
    expect(denied.headers.get('access-control-allow-origin')).toBeNull();

    const development = await buildApp({
      env: { NODE_ENV: 'development', KUTHURI_JWT_SECRET: 'test-secret' },
      store: await createStore()
    });
    const allowed = await development.request('/api/v1/health', {
      method: 'OPTIONS',
      headers: {
        Origin: 'http://localhost:5173',
        'Access-Control-Request-Method': 'GET'
      }
    });
    expect(allowed.status).toBe(200);
    expect(allowed.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
  });
});
