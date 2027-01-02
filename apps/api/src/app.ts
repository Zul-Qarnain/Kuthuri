/**
 * Hono application assembly — port of crates/api/src/lib.rs.
 */

import { Hono } from 'hono';
import { type AppVariables } from './auth.js';
import { resolveConfig, type Env } from './config.js';
import { ApiError, errorBody } from './errors.js';
import { adminRoutes } from './routes/admin.js';
import { authRoutes } from './routes/auth.js';
import { conversationRoutes } from './routes/conversations.js';
import { favoriteRoutes } from './routes/favorites.js';
import { listingRoutes } from './routes/listings.js';
import { viewingRoutes } from './routes/viewings.js';
import { uploadRoutes as defaultUploadRoutes } from './routes/uploads.js';
import { createStore, type Store } from './store.js';

export interface BuildAppOptions {
  env?: Env;
  store?: Store;
  uploadRoutes?: Hono<{ Variables: AppVariables }>;
}

function localhostOrigin(origin: string): boolean {
  const rest = origin.startsWith('http://')
    ? origin.slice(7)
    : origin.startsWith('https://')
      ? origin.slice(8)
      : undefined;
  if (!rest) return false;
  const host = rest.split(/[:/]/, 1)[0];
  return host === 'localhost' || host === '127.0.0.1';
}

export async function buildApp(
  options: BuildAppOptions = {}
): Promise<Hono<{ Variables: AppVariables }>> {
  const env = options.env ?? (typeof process === 'undefined' ? {} : process.env);
  const config = resolveConfig(env);
  const store = options.store ?? (await createStore({ databaseUrl: config.databaseUrl }));
  const app = new Hono<{ Variables: AppVariables }>();

  app.use('*', async (c, next) => {
    c.set('store', store);
    c.set('config', config);

    const origin = c.req.header('Origin');
    const production = config.env.NODE_ENV === 'production';
    const configuredOrigin = origin !== undefined && config.corsOrigins.includes(origin);
    const localOrigin = origin !== undefined && localhostOrigin(origin);
    // Localhost is a development convenience, never a production origin.
    const allowed =
      origin !== undefined &&
      (production ? configuredOrigin && !localOrigin : configuredOrigin || localOrigin);
    c.header('Vary', 'Origin, Access-Control-Request-Method, Access-Control-Request-Headers');
    if (allowed && origin) {
      c.header('Access-Control-Allow-Origin', origin);
      c.header('Access-Control-Allow-Credentials', 'true');
    }
    if (c.req.method === 'OPTIONS') {
      if (origin && !allowed) return new Response(null, { status: 403, headers: c.res.headers });
      c.header('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
      c.header('Access-Control-Allow-Headers', 'authorization,content-type');
      return new Response(null, { status: 200, headers: c.res.headers });
    }
    await next();
  });

  const api = new Hono<{ Variables: AppVariables }>();
  api.get('/health', (c) => c.json({ status: 'ok', version: '0.1.0' }));
  api.route('/', authRoutes());
  api.route('/', listingRoutes());
  api.route('/', favoriteRoutes());
  api.route('/', viewingRoutes());
  api.route('/', conversationRoutes());
  api.route('/', adminRoutes());
  api.route('/', options.uploadRoutes ?? defaultUploadRoutes());

  app.route('/api/v1', api);
  app.get('/health', (c) => c.json({ status: 'ok', version: '0.1.0' }));

  app.onError((error, c) => {
    if (error instanceof ApiError) {
      return c.json(errorBody(error), error.status as 400 | 401 | 403 | 404 | 409 | 429 | 500 | 503);
    }
    console.error(error);
    const apiError = ApiError.internal();
    return c.json(errorBody(apiError), 500);
  });

  return app;
}
