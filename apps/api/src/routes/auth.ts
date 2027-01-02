/**
 * Auth routes — port of crates/api/src/auth.rs:
 * POST /auth/otp/request, POST /auth/otp/verify, POST /auth/refresh, GET /me.
 */

import { Hono } from 'hono';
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
import type { UserRecord } from '../store.js';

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

    // Rate limit: max 5 OTP requests per phone per 15 minutes.
    const since = addMinutes(nowRfc3339(), -OTP_REQUEST_WINDOW_MINUTES);
    if (store.countOtpsSince(phone, since) >= OTP_REQUEST_MAX) {
      throw ApiError.rateLimited('too many OTP requests for this phone; try again later');
    }

    const code = randomOtpCode();
    const salt = randomHex(16);
    const now = nowRfc3339();
    store.createOtp({
      id: crypto.randomUUID(),
      phone,
      code_hash: await hashOtpCode(salt, code),
      salt,
      expires_at: addMinutes(now, OTP_TTL_MINUTES),
      attempts: 0,
      created_at: now,
      consumed_at: null
    });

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

    const otp = store.latestOtp(phone);
    if (!otp) throw ApiError.invalidOtp('no OTP requested for this phone');
    if (otp.attempts >= OTP_MAX_ATTEMPTS) {
      throw ApiError.rateLimited('too many failed attempts; request a new code');
    }
    if (nowRfc3339() > otp.expires_at) {
      throw ApiError.otpExpired('OTP has expired; request a new code');
    }
    if ((await hashOtpCode(otp.salt, body.code)) !== otp.code_hash) {
      const newAttempts = otp.attempts + 1;
      store.setOtpAttempts(otp.id, newAttempts);
      if (newAttempts >= OTP_MAX_ATTEMPTS) {
        throw ApiError.rateLimited('too many failed attempts; request a new code');
      }
      throw ApiError.invalidOtp('incorrect OTP code');
    }
    store.consumeOtp(otp.id, nowRfc3339());

    // Find or create the user. Phone verification always sets verified=true.
    let user = store.userByPhone(phone);
    if (user) {
      // Existing users may pick up the homeowner role; admin is never
      // grantable through this flow.
      if (role === 'homeowner' && !user.roles.includes('homeowner')) {
        store.addRole(user.id, 'homeowner');
        user.roles.push('homeowner');
      }
      store.markVerified(user.id);
      user.verified = true;
    } else {
      const name =
        typeof body.name === 'string' && body.name.trim().length > 0
          ? body.name
          : 'Kuthuri user';
      user = store.createUser({ phone, name, role });
    }

    const access_token = await issueAccessToken(user, config.jwtSecret);
    const refresh_token = await issueRefreshToken(store, user.id);
    return c.json({ access_token, refresh_token, user: userDto(user) });
  });

  // -------------------------------------------------------------------------
  // POST /auth/refresh (rotating)
  // -------------------------------------------------------------------------
  app.post('/auth/refresh', async (c) => {
    const store = c.get('store');
    const config = c.get('config');
    const body = (await readJson(c)) as { refresh_token?: string };
    if (typeof body.refresh_token !== 'string') {
      throw ApiError.validation('refresh_token is required');
    }
    const token = store.refreshTokenByHash(await sha256Hex(body.refresh_token));
    if (!token) throw ApiError.unauthorized('invalid refresh token');
    if (token.revoked_at !== null) {
      // Reuse of a rotated token: reject.
      throw ApiError.unauthorized('refresh token already used');
    }
    if (nowRfc3339() > token.expires_at) {
      throw ApiError.unauthorized('refresh token expired');
    }
    // Rotate: revoke the old token, issue a new pair.
    store.revokeRefreshToken(token.id, nowRfc3339());
    const user = store.userById(token.user_id);
    if (!user) throw ApiError.unauthorized('user not found');
    const access_token = await issueAccessToken(user, config.jwtSecret);
    const refresh_token = await issueRefreshToken(store, user.id);
    return c.json({ access_token, refresh_token });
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
