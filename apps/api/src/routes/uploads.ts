import { Hono } from 'hono';
import type { Context, Next } from 'hono';
import { requireAuth, type AppVariables } from '../auth.js';
import type { Env } from '../config.js';
import { canCreateListing } from '../domain.js';
import { ApiError } from '../errors.js';
import { presignUploads, validateUploadMetadata } from '../uploads.js';
import { readJson } from './auth.js';

type UploadContext = Context<{ Variables: AppVariables }>;

export interface LocalUploadRuntime {
  save: typeof import('../local-uploads.js').saveLocalUploads;
  read: typeof import('../local-uploads.js').readLocalUpload;
  directory: (env: Env) => string | Promise<string>;
}

async function requireUploader(c: UploadContext, next: Next): Promise<void> {
  const user = c.get('user')!;
  if (!user.roles.some((role) => canCreateListing(role))) {
    throw ApiError.forbidden('only homeowners or admins can upload listing images');
  }
  await next();
}

function isFile(value: unknown): value is File {
  return (
    typeof value === 'object' &&
    value !== null &&
    'arrayBuffer' in value &&
    'name' in value &&
    'type' in value &&
    'size' in value
  );
}

function requireNodeUploads(): void {
  if (typeof process === 'undefined' || typeof process.versions?.node !== 'string') {
    throw ApiError.uploadUnavailable('Local disk uploads require a Node runtime');
  }
}

async function defaultDirectory(env: Env): Promise<string> {
  requireNodeUploads();
  if (env.UPLOAD_DIR) return env.UPLOAD_DIR;
  // Runtime-loaded so Wrangler does not include Node builtins in Worker builds.
  const osModulePath = 'node:os';
  const pathModulePath = 'node:path';
  const { tmpdir } = (await import(/* @vite-ignore */ osModulePath)) as typeof import('node:os');
  const { join } = (await import(/* @vite-ignore */ pathModulePath)) as typeof import('node:path');
  return join(tmpdir(), 'kuthuri-uploads');
}

async function defaultLocalRuntime(): Promise<LocalUploadRuntime> {
  requireNodeUploads();
  // This fallback keeps direct buildApp/test usage working. Node/Vercel entries
  // inject node-upload-routes.ts so their bundler statically traces this module.
  const localUploadsModulePath = '../local-uploads.js';
  const local = (await import(/* @vite-ignore */ localUploadsModulePath)) as typeof import('../local-uploads.js');
  return {
    save: local.saveLocalUploads,
    read: local.readLocalUpload,
    directory: defaultDirectory
  };
}

function validationError(error: unknown): ApiError {
  return ApiError.validation(error instanceof Error ? error.message : 'invalid upload');
}

export function uploadRoutes(runtime?: LocalUploadRuntime): Hono<{ Variables: AppVariables }> {
  const app = new Hono<{ Variables: AppVariables }>();

  app.post('/uploads/presign', requireAuth, requireUploader, async (c) => {
    const body = (await readJson(c)) as { files?: unknown };
    try {
      const items = await presignUploads(body.files, c.get('config').env);
      return c.json({ items });
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('R2 upload storage is not configured')) {
        throw ApiError.uploadUnavailable(error.message);
      }
      throw validationError(error);
    }
  });

  app.post('/uploads/local', requireAuth, requireUploader, async (c) => {
    requireNodeUploads();
    const form = await c.req.formData().catch(() => {
      throw ApiError.validation('invalid multipart body');
    });
    const files = [...form.getAll('files'), ...form.getAll('file')].filter(isFile);
    if (files.length === 0) throw ApiError.validation('at least one upload file is required');
    try {
      validateUploadMetadata(
        files.map((file) => ({ filename: file.name, contentType: file.type, size: file.size }))
      );
      const local = runtime ?? (await defaultLocalRuntime());
      const config = c.get('config');
      const publicBase =
        config.env.PUBLIC_UPLOAD_URL || `${new URL(c.req.url).origin}/api/v1/uploads/files`;
      const items = await local.save(files, await local.directory(config.env), publicBase);
      return c.json({ items }, 201);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw validationError(error);
    }
  });

  app.get('/uploads/files/:key', async (c) => {
    requireNodeUploads();
    const local = runtime ?? (await defaultLocalRuntime());
    const stored = await local.read(
      await local.directory(c.get('config').env),
      c.req.param('key')!
    );
    if (!stored) throw ApiError.notFound('upload not found');
    return new Response(stored.bytes, {
      headers: {
        'Content-Type': stored.contentType,
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff'
      }
    });
  });

  return app;
}
