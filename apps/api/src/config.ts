/**
 * Runtime configuration — port of crates/api/src/config.rs.
 * `env` is a plain record of string env vars: process.env on Node/Vercel,
 * the Workers `env` binding on Cloudflare.
 */

export interface Env {
  PORT?: string;
  DATABASE_URL?: string;
  KUTHURI_JWT_SECRET?: string;
  KUTHURI_DEV_OTP?: string;
  KUTHURI_CORS_ORIGINS?: string;
  CORS_ORIGINS?: string;
}

/** Development fallback secret. Never use in production. */
export const DEFAULT_JWT_SECRET = 'kuthuri-dev-insecure-secret-change-me';

export interface Config {
  port: number;
  databaseUrl: string;
  jwtSecret: string;
  devOtp: boolean;
  corsOrigins: string[];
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

export function resolveConfig(env: Env): Config {
  const port = Number(env.PORT) || 8080;
  const databaseUrl = env.DATABASE_URL ?? 'sqlite://kuthuri.db?mode=rwc';
  const jwtSecret = env.KUTHURI_JWT_SECRET ?? DEFAULT_JWT_SECRET;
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
  return { port, databaseUrl, jwtSecret, devOtp, corsOrigins };
}
