/**
 * Vitest suite for the upload-validation and R2 presigning module
 * (apps/api/src/uploads.ts).
 *
 * All credentials are dummy values and no network calls are made: presigning
 * is pure Web Crypto + string building. Signatures are cross-checked with an
 * independent node:crypto implementation of AWS SigV4.
 */

import { createHash, createHmac } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ALLOWED_UPLOAD_TYPES,
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_FILES,
  presignUpload,
  presignUploads,
  r2ConfigFromEnv,
  validateUploadCount,
  validateUploadMetadata,
  type UploadMetadata
} from '../src/uploads';

// --- Fixtures -----------------------------------------------------------------

const DUMMY_ENV = {
  R2_ACCOUNT_ID: 'dummyaccount',
  R2_ACCESS_KEY_ID: 'AKIADUMMYEXAMPLE',
  R2_SECRET_ACCESS_KEY: 'dummySecret/dummy+key==',
  R2_BUCKET: 'dummy-bucket',
  R2_PUBLIC_URL: 'https://pub-dummy.r2.dev'
};

const FIXED_NOW = new Date('2024-06-01T12:00:00.000Z');
const FIXED_UUID = '12345678-1234-4234-8234-123456789abc';

const JPEG: UploadMetadata = { filename: 'photo.jpg', contentType: 'image/jpeg', size: 1024 };
const PNG: UploadMetadata = { filename: 'pic.png', contentType: 'image/png', size: 2048 };

function mockUuid(): void {
  vi.spyOn(crypto, 'randomUUID').mockReturnValue(
    FIXED_UUID as ReturnType<typeof crypto.randomUUID>
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

// --- Constants ----------------------------------------------------------------

describe('constants', () => {
  it('exposes the documented limits', () => {
    expect(MAX_UPLOAD_FILES).toBe(5);
    expect(MAX_UPLOAD_BYTES).toBe(5 * 1024 * 1024);
    expect(ALLOWED_UPLOAD_TYPES).toEqual(['image/jpeg', 'image/png', 'image/webp']);
  });
});

// --- validateUploadMetadata ----------------------------------------------------

describe('validateUploadMetadata', () => {
  it('returns normalized metadata for a valid array', () => {
    const result = validateUploadMetadata([JPEG, PNG]);
    expect(result).toEqual([JPEG, PNG]);
  });

  it('accepts the boundaries: exactly 5 files of exactly 5 MiB', () => {
    const items = Array.from({ length: MAX_UPLOAD_FILES }, () => ({
      filename: 'a.jpg',
      contentType: 'image/jpeg',
      size: MAX_UPLOAD_BYTES
    }));
    expect(validateUploadMetadata(items)).toHaveLength(MAX_UPLOAD_FILES);
  });

  it.each([
    ['a non-array value', 'not-an-array'],
    ['null', null],
    ['an object', { filename: 'a.jpg' }]
  ])('rejects %s', (_label, input) => {
    expect(() => validateUploadMetadata(input)).toThrowError(/array/);
  });

  it('rejects an empty array', () => {
    expect(() => validateUploadMetadata([])).toThrowError(/at least one/i);
  });

  it('rejects more than 5 files', () => {
    const items = Array.from({ length: MAX_UPLOAD_FILES + 1 }, () => ({ ...JPEG }));
    expect(() => validateUploadMetadata(items)).toThrowError(/at most 5/);
  });

  it('rejects a non-object item', () => {
    expect(() => validateUploadMetadata(['nope'])).toThrowError(/object/);
  });

  it.each([
    ['missing', { filename: undefined }],
    ['empty', { filename: '' }],
    ['whitespace', { filename: '   ' }],
    ['non-string', { filename: 42 }]
  ])('rejects a %s filename', (_label, patch) => {
    expect(() =>
      validateUploadMetadata([{ ...JPEG, ...patch }])
    ).toThrowError(/filename/);
  });

  it('rejects a missing or unsupported content type', () => {
    expect(() =>
      validateUploadMetadata([{ ...JPEG, contentType: undefined }])
    ).toThrowError(/contentType/);
    expect(() =>
      validateUploadMetadata([{ ...JPEG, contentType: 'image/gif' }])
    ).toThrowError(/contentType/);
    expect(() =>
      validateUploadMetadata([{ ...JPEG, contentType: 'text/html' }])
    ).toThrowError(/contentType/);
  });

  it.each([
    ['missing', { size: undefined }],
    ['zero', { size: 0 }],
    ['negative', { size: -1 }],
    ['non-integer', { size: 1.5 }],
    ['NaN', { size: Number.NaN }]
  ])('rejects a %s size', (_label, patch) => {
    expect(() => validateUploadMetadata([{ ...JPEG, ...patch }])).toThrowError(/size/);
  });

  it('rejects a size over 5 MiB', () => {
    expect(() =>
      validateUploadMetadata([{ ...JPEG, size: MAX_UPLOAD_BYTES + 1 }])
    ).toThrowError(/5 ?MiB|5242880|exceed/i);
  });
});

// --- validateUploadCount -------------------------------------------------------

describe('validateUploadCount', () => {
  it('accepts counts within 1..=5', () => {
    expect(() => validateUploadCount(1)).not.toThrow();
    expect(() => validateUploadCount(5)).not.toThrow();
  });

  it.each([0, -1, 6, 100, 1.5, Number.NaN])('rejects count %s', (count) => {
    expect(() => validateUploadCount(count)).toThrowError();
  });
});

// --- r2ConfigFromEnv -----------------------------------------------------------

describe('r2ConfigFromEnv', () => {
  it('returns undefined when any required variable is missing', () => {
    expect(r2ConfigFromEnv({})).toBeUndefined();
    const { R2_BUCKET: _bucket, ...rest } = DUMMY_ENV;
    expect(r2ConfigFromEnv(rest)).toBeUndefined();
    expect(r2ConfigFromEnv({ ...DUMMY_ENV, R2_SECRET_ACCESS_KEY: '' })).toBeUndefined();
  });

  it('builds a config with region defaulting to auto and no endpoint', () => {
    const config = r2ConfigFromEnv(DUMMY_ENV);
    expect(config).toEqual({
      accountId: 'dummyaccount',
      accessKeyId: 'AKIADUMMYEXAMPLE',
      secretAccessKey: 'dummySecret/dummy+key==',
      bucket: 'dummy-bucket',
      publicUrl: 'https://pub-dummy.r2.dev',
      region: 'auto',
      endpoint: undefined
    });
  });

  it('honours R2_REGION and R2_ENDPOINT when present', () => {
    const config = r2ConfigFromEnv({
      ...DUMMY_ENV,
      R2_REGION: 'us-east-1',
      R2_ENDPOINT: 'https://custom.example.com'
    });
    expect(config?.region).toBe('us-east-1');
    expect(config?.endpoint).toBe('https://custom.example.com');
  });
});

// --- presignUpload -------------------------------------------------------------

describe('presignUpload', () => {
  it('generates an HTTPS R2 presigned PUT URL with the bucket/key path', async () => {
    mockUuid();
    const config = r2ConfigFromEnv(DUMMY_ENV);
    expect(config).toBeDefined();
    const result = await presignUpload(JPEG, config!, FIXED_NOW);

    expect(result.method).toBe('PUT');
    expect(result.headers).toEqual({ 'content-type': 'image/jpeg' });
    expect(result.key).toBe(`uploads/${FIXED_UUID}.jpg`);

    const url = new URL(result.uploadUrl);
    expect(url.protocol).toBe('https:');
    expect(url.host).toBe('dummyaccount.r2.cloudflarestorage.com');
    expect(url.pathname).toBe(`/dummy-bucket/uploads/${FIXED_UUID}.jpg`);
  });

  it('sets all X-Amz query parameters', async () => {
    mockUuid();
    const config = r2ConfigFromEnv(DUMMY_ENV);
    const result = await presignUpload(PNG, config!, FIXED_NOW);
    const params = new URL(result.uploadUrl).searchParams;

    expect(params.get('X-Amz-Algorithm')).toBe('AWS4-HMAC-SHA256');
    expect(params.get('X-Amz-Credential')).toBe(
      'AKIADUMMYEXAMPLE/20240601/auto/s3/aws4_request'
    );
    expect(params.get('X-Amz-Date')).toBe('20240601T120000Z');
    expect(params.get('X-Amz-Expires')).toBe('900');
    expect(params.get('X-Amz-SignedHeaders')).toBe('content-type;host');
    expect(params.get('X-Amz-Signature')).toMatch(/^[0-9a-f]{64}$/);
  });

  it('derives a safe extension from the content type', async () => {
    mockUuid();
    const config = r2ConfigFromEnv(DUMMY_ENV);
    expect((await presignUpload(JPEG, config!, FIXED_NOW)).key).toMatch(/\.jpg$/);
    expect((await presignUpload(PNG, config!, FIXED_NOW)).key).toMatch(/\.png$/);
    expect(
      (await presignUpload({ ...JPEG, contentType: 'image/webp' }, config!, FIXED_NOW)).key
    ).toMatch(/\.webp$/);
  });

  it('forms publicUrl from config.publicUrl plus the key', async () => {
    mockUuid();
    const config = r2ConfigFromEnv(DUMMY_ENV);
    const result = await presignUpload(JPEG, config!, FIXED_NOW);
    expect(result.publicUrl).toBe(`https://pub-dummy.r2.dev/uploads/${FIXED_UUID}.jpg`);
  });

  it('is deterministic when a fixed now and UUID are supplied', async () => {
    mockUuid();
    const config = r2ConfigFromEnv(DUMMY_ENV);
    const first = await presignUpload(JPEG, config!, FIXED_NOW);
    const second = await presignUpload(JPEG, config!, FIXED_NOW);
    expect(second.uploadUrl).toBe(first.uploadUrl);
    expect(second.key).toBe(first.key);
  });

  it('honours a custom endpoint and region', async () => {
    mockUuid();
    const config = r2ConfigFromEnv({
      ...DUMMY_ENV,
      R2_REGION: 'us-east-1',
      R2_ENDPOINT: 'https://custom.example.com/'
    });
    const result = await presignUpload(JPEG, config!, FIXED_NOW);
    const url = new URL(result.uploadUrl);
    expect(url.host).toBe('custom.example.com');
    expect(url.pathname).toBe(`/dummy-bucket/uploads/${FIXED_UUID}.jpg`);
    expect(url.searchParams.get('X-Amz-Credential')).toBe(
      'AKIADUMMYEXAMPLE/20240601/us-east-1/s3/aws4_request'
    );
  });

  it('produces a correct AWS SigV4 signature (cross-checked with node:crypto)', async () => {
    mockUuid();
    const config = r2ConfigFromEnv(DUMMY_ENV);
    const result = await presignUpload(JPEG, config!, FIXED_NOW);

    const url = new URL(result.uploadUrl);
    const params = new URLSearchParams(url.search);
    const signature = params.get('X-Amz-Signature');
    expect(signature).toMatch(/^[0-9a-f]{64}$/);
    params.delete('X-Amz-Signature');

    // Independent RFC 3986 encoder + canonical request, per AWS SigV4 docs.
    const encode = (value: string): string =>
      encodeURIComponent(value).replace(
        /[!'()*]/g,
        (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
      );
    const canonicalQuery = [...params.entries()]
      .map(([k, v]) => `${encode(k)}=${encode(v)}`)
      .sort()
      .join('&');
    const canonicalRequest = [
      'PUT',
      url.pathname,
      canonicalQuery,
      `content-type:${JPEG.contentType}`,
      `host:${url.host}`,
      '',
      'content-type;host',
      'UNSIGNED-PAYLOAD'
    ].join('\n');

    const scope = '20240601/auto/s3/aws4_request';
    const stringToSign = [
      'AWS4-HMAC-SHA256',
      '20240601T120000Z',
      scope,
      createHash('sha256').update(canonicalRequest, 'utf8').digest('hex')
    ].join('\n');

    const hmac = (key: string | Buffer, data: string): Buffer =>
      createHmac('sha256', key).update(data, 'utf8').digest();
    const kSigning = hmac(
      hmac(hmac(hmac(`AWS4${DUMMY_ENV.R2_SECRET_ACCESS_KEY}`, '20240601'), 'auto'), 's3'),
      'aws4_request'
    );
    const expected = hmac(kSigning, stringToSign).toString('hex');

    expect(signature).toBe(expected);
  });
});

// --- presignUploads ------------------------------------------------------------

describe('presignUploads', () => {
  it('throws a clear error when R2 is not configured', async () => {
    await expect(presignUploads([JPEG], {})).rejects.toThrowError(/not configured/i);
    const { R2_BUCKET: _bucket, ...rest } = DUMMY_ENV;
    await expect(presignUploads([JPEG], rest)).rejects.toThrowError(/not configured/i);
  });

  it('validates metadata before presigning', async () => {
    await expect(presignUploads([], DUMMY_ENV)).rejects.toThrowError(/at least one/i);
    await expect(
      presignUploads([{ ...JPEG, contentType: 'image/gif' }], DUMMY_ENV)
    ).rejects.toThrowError(/contentType/);
  });

  it('presigns every validated item', async () => {
    const result = await presignUploads([JPEG, PNG], DUMMY_ENV);
    expect(result).toHaveLength(2);
    for (const item of result) {
      expect(item.method).toBe('PUT');
      const url = new URL(item.uploadUrl);
      expect(url.host).toBe('dummyaccount.r2.cloudflarestorage.com');
      expect(url.pathname.startsWith('/dummy-bucket/uploads/')).toBe(true);
      expect(item.publicUrl.startsWith('https://pub-dummy.r2.dev/uploads/')).toBe(true);
    }
    expect(result[0]!.headers['content-type']).toBe('image/jpeg');
    expect(result[1]!.headers['content-type']).toBe('image/png');
  });
});
