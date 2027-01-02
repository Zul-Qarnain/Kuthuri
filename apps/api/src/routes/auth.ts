/**
 * Auth routes — port of crates/api/src/auth.rs:
 * POST /auth/otp/request, POST /auth/otp/verify, POST /auth/refresh, GET /me.
 */

import { Hono, type Context } from 'hono';
import {
  OTP_MAX_ATTEMPTS,
  OTP_REQUEST_MAX,
  OTP_REQUEST_WINDOW_MINUTES,
  OTP_TTL_MINUTES,
  issueAccessToken,
  issueRefreshToken,
  requireAuth,
  type AppVariables
} from '../auth.js';
import {
  addMinutes,
  hashOtpCode,
  normalizePhone,
  nowRfc3339,
  randomHex,
  randomOtpCode,
  sha256Hex,
  PhoneError,
  type Role
} from '../domain.js';
import { ApiError } from '../errors.js';
import type { Config } from '../config.js';
import type { UserRecord } from '../store.js';

const REFRESH_COOKIE_NAME = 'kuthuri_refresh';
const REFRESH_COOKIE_MAX_AGE = 30 * 24 * 60 * 60;
type AuthContext = Context<{ Variables: AppVariables }>;

function refreshCookieAttributes(c: AuthContext, config: Config): string {
  const sameSite = config.env.COOKIE_SAMESITE?.toLowerCase() === 'none' ? 'None' : 'Lax';
  const secure =
    sameSite === 'None' ||
    c.req.url.startsWith('https:') ||
    ['1', 'true'].includes(config.env.COOKIE_SECURE ?? '');
  return `Path=/api/v1/auth; HttpOnly; SameSite=${sameSite}${secure ? '; Secure' : ''}`;
}

function setRefreshCookie(c: AuthContext, config: Config, token: string): void {
  c.header(
    'Set-Cookie',
    `${REFRESH_COOKIE_NAME}=${encodeURIComponent(token)}; ${refreshCookieAttributes(c, config)}; Max-Age=${REFRESH_COOKIE_MAX_AGE}`
  );
}

function clearRefreshCookie(c: AuthContext, config: Config): void {
  c.header(
    'Set-Cookie',
    `${REFRESH_COOKIE_NAME}=; ${refreshCookieAttributes(c, config)}; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT`
  );
}

function cookieRefreshToken(c: AuthContext): string | undefined {
  const header = c.req.header('Cookie');
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const [name, ...value] = part.trim().split('=');
    if (name === REFRESH_COOKIE_NAME) {
      try {
        return decodeURIComponent(value.join('='));
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

async function readOptionalRefreshBody(c: AuthContext): Promise<{ refresh_token?: unknown }> {
  const text = await c.req.text();
  if (!text.trim()) return {};
  try {
    const body: unknown = JSON.parse(text);
    if (body === null || typeof body !== 'object' || Array.isArray(body)) {
      throw new Error('not an object');
    }
    return body as { refresh_token?: unknown };
  } catch {
    throw ApiError.validation('invalid JSON body');
  }
}

export function authRoutes(): Hono<{ Variables: AppVariables }> {
  const app = new Hono<{ Variables: AppVariables }>();

  // -------------------------------------------------------------------------
  // POST /auth/otp/request
  // -------------------------------------------------------------------------
  app.post('/auth/otp/request', async (c) => {
    const store = c.get('store');
    const config = c.get('config');
    const body = (await readJson(c)) as { phone?: string };
    if (typeof body.phone !== 'string') {
      throw ApiError.validation('phone is required');
    }
    let phone: string;
    try {
      phone = normalizePhone(body.phone);
    } catch (e) {
      throw ApiError.validation((e as PhoneError).message);
    }

    if (config.env.NODE_ENV === 'production' && c.get('services').sms.mode === 'mock') {
      throw ApiError.internal('SMS provider is not configured');
    }

    // Rate limit: max 5 OTP requests per phone per 15 minutes.
    const since = addMinutes(nowRfc3339(), -OTP_REQUEST_WINDOW_MINUTES);
    if (await store.countOtpsSince(phone, since) >= OTP_REQUEST_MAX) {
      throw ApiError.rateLimited('too many OTP requests for this phone; try again later');
    }

    const code = randomOtpCode();
    const salt = randomHex(16);
    const now = nowRfc3339();
    await store.createOtp({
      id: crypto.randomUUID(),
      phone,
      code_hash: await hashOtpCode(salt, code),
      salt,
      expires_at: addMinutes(now, OTP_TTL_MINUTES),
      attempts: 0,
      created_at: now,
      consumed_at: null
    });
    try {
      await c.get('services').sms.sendOtp({ phone, code });
    } catch {
      throw ApiError.internal('could not send OTP through the SMS provider');
    }

    return c.json({
      sent: true,
      ...(config.devOtp ? { dev_code: code } : {})
    });
  });

  // -------------------------------------------------------------------------
  // POST /auth/otp/verify
  // -------------------------------------------------------------------------
  app.post('/auth/otp/verify', async (c) => {
    const store = c.get('store');
    const config = c.get('config');
    const body = (await readJson(c)) as {
      phone?: string;
      code?: string;
      name?: string | null;
      role?: string | null;
    };
    if (typeof body.phone !== 'string' || typeof body.code !== 'string') {
      throw ApiError.validation('phone and code are required');
    }
    if (body.name != null && typeof body.name !== 'string') {
      throw ApiError.validation('name must be a string');
    }
    let phone: string;
    try {
      phone = normalizePhone(body.phone);
    } catch (e) {
      throw ApiError.validation((e as PhoneError).message);
    }

    let role: Role;
    switch (body.role) {
      case undefined:
      case null:
      case 'customer':
        role = 'customer';
        break;
      case 'homeowner':
        role = 'homeowner';
        break;
      case 'admin':
        throw ApiError.validation("role 'admin' cannot be requested via OTP");
      default:
        throw ApiError.validation(`unknown role: ${body.role}`);
    }

    const otp = await store.latestOtp(phone);
    if (!otp) throw ApiError.invalidOtp('no OTP requested for this phone');
    if (otp.attempts >= OTP_MAX_ATTEMPTS) {
      throw ApiError.rateLimited('too many failed attempts; request a new code');
    }
    if (nowRfc3339() > otp.expires_at) {
      throw ApiError.otpExpired('OTP has expired; request a new code');
    }
    if ((await hashOtpCode(otp.salt, body.code)) !== otp.code_hash) {
      const newAttempts = otp.attempts + 1;
      await store.setOtpAttempts(otp.id, newAttempts);
      if (newAttempts >= OTP_MAX_ATTEMPTS) {
        throw ApiError.rateLimited('too many failed attempts; request a new code');
      }
      throw ApiError.invalidOtp('incorrect OTP code');
    }
    await store.consumeOtp(otp.id, nowRfc3339());

    // Find or create the user. Phone verification always sets verified=true.
    let user = await store.userByPhone(phone);
    if (user) {
      // Existing users may pick up the homeowner role; admin is never
      // grantable through this flow.
      if (role === 'homeowner' && !user.roles.includes('homeowner')) {
        await store.addRole(user.id, 'homeowner');
        user.roles.push('homeowner');
      }
      await store.markVerified(user.id);
      user.verified = true;
    } else {
      const name =
        typeof body.name === 'string' && body.name.trim().length > 0
          ? body.name
          : 'Kuthuri user';
      user = await store.createUser({ phone, name, role });
    }

    const access_token = await issueAccessToken(user, config.jwtSecret);
    const refresh_token = await issueRefreshToken(store, user.id);
    setRefreshCookie(c, config, refresh_token);
    return c.json({ access_token, refresh_token, user: userDto(user) });
  });

  // -------------------------------------------------------------------------
  // POST /auth/refresh (rotating)
  // -------------------------------------------------------------------------
  app.post('/auth/refresh', async (c) => {
    const store = c.get('store');
    const config = c.get('config');
    const body = await readOptionalRefreshBody(c);
    if (body.refresh_token !== undefined && typeof body.refresh_token !== 'string') {
      throw ApiError.validation('refresh_token must be a string');
    }
    const rawToken =
      typeof body.refresh_token === 'string' ? body.refresh_token : cookieRefreshToken(c);
    if (!rawToken) throw ApiError.validation('refresh_token is required');
    const token = await store.refreshTokenByHash(await sha256Hex(rawToken));
    if (!token) throw ApiError.unauthorized('invalid refresh token');
    if (token.revoked_at !== null) {
      // Reuse of a rotated token: reject.
      throw ApiError.unauthorized('refresh token already used');
    }
    if (nowRfc3339() > token.expires_at) {
      throw ApiError.unauthorized('refresh token expired');
    }
    // Rotate: revoke the old token, issue a new pair.
    await store.revokeRefreshToken(token.id, nowRfc3339());
    const user = await store.userById(token.user_id);
    if (!user) throw ApiError.unauthorized('user not found');
    const access_token = await issueAccessToken(user, config.jwtSecret);
    const refresh_token = await issueRefreshToken(store, user.id);
    setRefreshCookie(c, config, refresh_token);
    return c.json({ access_token, refresh_token });
  });

  // -------------------------------------------------------------------------
  // POST /auth/logout (revoke bearer/cookie refresh and clear the web cookie)
  // -------------------------------------------------------------------------
  app.post('/auth/logout', async (c) => {
    const store = c.get('store');
    const config = c.get('config');
    const body = await readOptionalRefreshBody(c);
    const rawToken =
      typeof body.refresh_token === 'string' ? body.refresh_token : cookieRefreshToken(c);
    if (rawToken) {
      const token = await store.refreshTokenByHash(await sha256Hex(rawToken));
      if (token) await store.revokeRefreshToken(token.id, nowRfc3339());
    }
    clearRefreshCookie(c, config);
    return c.json({ logged_out: true });
  });

  // -------------------------------------------------------------------------
  // GET /me
  // -------------------------------------------------------------------------
  app.get('/me', requireAuth, (c) => {
    return c.json(userDto(c.get('user')!));
  });

  return app;
}

export function userDto(user: UserRecord) {
  return {
    id: user.id,
    phone: user.phone,
    name: user.name,
    roles: user.roles,
    verified: user.verified
  };
}

/** Parses a JSON body, mapping parse failures to a 400 validation_error. */
export async function readJson(c: {
  req: { json(): Promise<unknown> };
}): Promise<Record<string, unknown>> {
  try {
    const body = await c.req.json();
    if (body === null || typeof body !== 'object' || Array.isArray(body)) {
      throw new Error('not an object');
    }
    return body as Record<string, unknown>;
  } catch {
    throw ApiError.validation('invalid JSON body');
  }
}
