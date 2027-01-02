/**
 * Runtime configuration — port of crates/api/src/config.rs.
 * `env` is a plain record of string env vars: process.env on Node/Vercel,
 * the Workers `env` binding on Cloudflare.
 */

export interface Env {
  NODE_ENV?: string;
  PORT?: string;
  DATABASE_URL?: string;
  KUTHURI_JWT_SECRET?: string;
  KUTHURI_LOCATION_SALT?: string;
  KUTHURI_DEV_OTP?: string;
  KUTHURI_CORS_ORIGINS?: string;
  CORS_ORIGINS?: string;
  [key: string]: string | undefined;
}

/** Development fallback secret. Never use in production. */
export const DEFAULT_JWT_SECRET = 'kuthuri-dev-insecure-secret-change-me';

export interface Config {
  port: number;
  databaseUrl: string;
  jwtSecret: string;
  locationSalt: string;
  devOtp: boolean;
  corsOrigins: string[];
  env: Env;
}

const DEFAULT_CORS_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:3000',
  'http://localhost:4173',
  'http://localhost:8080',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:4173',
  'http://127.0.0.1:8080'
];

export function assertProductionConfig(env: Env): void {
  const secret = env.KUTHURI_JWT_SECRET;
  if (
    env.NODE_ENV === 'production' &&
    (!secret?.trim() || secret === DEFAULT_JWT_SECRET)
  ) {
    throw new Error('KUTHURI_JWT_SECRET must be set to a non-default value when NODE_ENV=production');
  }
  const locationSalt = env.KUTHURI_LOCATION_SALT;
  if (
    env.NODE_ENV === 'production' &&
    locationSalt !== undefined &&
    (!locationSalt.trim() || locationSalt === DEFAULT_JWT_SECRET)
  ) {
    throw new Error('KUTHURI_LOCATION_SALT must be a non-default value when set in production');
  }
}

export function resolveConfig(env: Env): Config {
  assertProductionConfig(env);
  const port = Number(env.PORT) || 8080;
  const databaseUrl = env.DATABASE_URL ?? '';
  const jwtSecret = env.KUTHURI_JWT_SECRET ?? DEFAULT_JWT_SECRET;
  const locationSalt = env.KUTHURI_LOCATION_SALT?.trim() || jwtSecret;
  if (jwtSecret === DEFAULT_JWT_SECRET) {
    // Loud dev warning, same wording as the Rust config.
    console.warn(
      'warning: KUTHURI_JWT_SECRET is unset or still the public dev default; ' +
        'JWTs are signed with a publicly known secret. Set KUTHURI_JWT_SECRET.'
    );
  }
  const devOtp =
    env.KUTHURI_DEV_OTP === '1' || env.KUTHURI_DEV_OTP?.toLowerCase() === 'true';
  const configuredCors = env.KUTHURI_CORS_ORIGINS ?? env.CORS_ORIGINS;
  const corsOrigins = configuredCors
    ? configuredCors.split(',')
        .map((s) => s.trim())
        .filter((s) => s.length > 0)
    : DEFAULT_CORS_ORIGINS;
  return { port, databaseUrl, jwtSecret, locationSalt, devOtp, corsOrigins, env };
}
