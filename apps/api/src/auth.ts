/**
 * Auth: JWT access tokens, rotating refresh tokens, OTP codes and the Hono
 * auth middleware — port of crates/api/src/auth.rs.
 */

import type { Context, Next } from 'hono';
import type { Config } from './config.js';
import {
  addDays,
  randomHex,
  rfc3339,
  sha256Hex,
  signJwt,
  verifyJwt,
  type Role
} from './domain.js';
import { ApiError } from './errors.js';
import type { Store, UserRecord } from './store.js';
import type { AppServices } from './services.js';

export const OTP_TTL_MINUTES = 5;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_REQUEST_WINDOW_MINUTES = 15;
export const OTP_REQUEST_MAX = 5;
export const ACCESS_TOKEN_TTL_SECONDS = 3600;
export const REFRESH_TOKEN_TTL_DAYS = 30;

export interface AppVariables {
  store: Store;
  config: Config;
  services: AppServices;
  user?: UserRecord;
}

export function bearerToken(authorization: string | undefined): string | undefined {
  return authorization?.startsWith('Bearer ') ? authorization.slice(7) : undefined;
}

export async function issueAccessToken(user: UserRecord, secret: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return signJwt(
    {
      sub: user.id,
      roles: user.roles as string[],
      iat: now,
      exp: now + ACCESS_TOKEN_TTL_SECONDS
    },
    secret
  );
}

export async function issueRefreshToken(store: Store, userId: string): Promise<string> {
  const raw = randomHex(32);
  const now = new Date();
  await store.createRefreshToken({
    id: crypto.randomUUID(),
    user_id: userId,
    token_hash: await sha256Hex(raw),
    expires_at: addDays(rfc3339(now), REFRESH_TOKEN_TTL_DAYS),
    revoked_at: null,
    created_at: rfc3339(now)
  });
  return raw;
}

/** Resolves the authenticated user from the Bearer JWT (roles loaded fresh). */
async function authenticate(c: Context<{ Variables: AppVariables }>): Promise<UserRecord> {
  const store = c.get('store');
  const config = c.get('config');
  const token = bearerToken(c.req.header('Authorization'));
  if (!token) throw ApiError.unauthorized('missing bearer token');
  let claims;
  try {
    claims = await verifyJwt(token, config.jwtSecret);
  } catch {
    throw ApiError.unauthorized('invalid or expired access token');
  }
  const user = await store.userById(claims.sub);
  if (!user) throw ApiError.unauthorized('user not found');
  return user;
}

/** Requires authentication; sets c.get('user'). */
export async function requireAuth(c: Context<{ Variables: AppVariables }>, next: Next) {
  c.set('user', await authenticate(c));
  await next();
}

/** Best-effort auth: sets c.get('user') when a valid token is present. */
export async function optionalAuth(c: Context<{ Variables: AppVariables }>, next: Next) {
  try {
    c.set('user', await authenticate(c));
  } catch {
    // anonymous
  }
  await next();
}

/** Requires the admin role (port of the Rust AdminUser extractor). */
export async function requireAdmin(c: Context<{ Variables: AppVariables }>, next: Next) {
  const user = await authenticate(c);
  if (!user.roles.some((r: Role) => r === 'admin')) {
    throw ApiError.forbidden('admin role required');
  }
  c.set('user', user);
  await next();
}
