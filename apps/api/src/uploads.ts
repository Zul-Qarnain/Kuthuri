/**
 * Upload validation + Cloudflare R2 presigned PUT URLs.
 *
 * Validation mirrors the API's strict input-checking style (plain Errors with
 * clear messages). Presigning implements AWS Signature Version 4 for an
 * S3-compatible R2 endpoint using only Web Crypto — no AWS SDK, no network
 * calls. The resulting URL is handed to the client, which PUTs the file
 * directly to R2.
 */

export const MAX_UPLOAD_FILES = 5;
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MiB
export const ALLOWED_UPLOAD_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export interface UploadMetadata {
  filename: string;
  contentType: string;
  size: number;
}

const PRESIGN_EXPIRES_SECONDS = 900;

const EXTENSION_BY_CONTENT_TYPE: Record<(typeof ALLOWED_UPLOAD_TYPES)[number], string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp'
};

// --- Validation ----------------------------------------------------------------

export function validateUploadMetadata(input: unknown): UploadMetadata[] {
  if (!Array.isArray(input)) {
    throw new Error('upload metadata must be an array of file descriptors');
  }
  if (input.length === 0) {
    throw new Error('at least one upload file is required');
  }
  if (input.length > MAX_UPLOAD_FILES) {
    throw new Error(`at most ${MAX_UPLOAD_FILES} files may be uploaded at once`);
  }
  return input.map((item, index) => validateOne(item, index));
}

function validateOne(item: unknown, index: number): UploadMetadata {
  const label = `upload ${index + 1}`;
  if (typeof item !== 'object' || item === null || Array.isArray(item)) {
    throw new Error(`${label} must be an object with filename, contentType and size`);
  }
  const { filename, contentType, size } = item as Record<string, unknown>;

  if (typeof filename !== 'string' || filename.trim().length === 0) {
    throw new Error(`${label}: filename must be a non-empty string`);
  }
  if (
    typeof contentType !== 'string' ||
    !(ALLOWED_UPLOAD_TYPES as readonly string[]).includes(contentType)
  ) {
    throw new Error(
      `${label}: contentType must be one of ${ALLOWED_UPLOAD_TYPES.join(', ')}`
    );
  }
  if (typeof size !== 'number' || !Number.isSafeInteger(size) || size <= 0) {
    throw new Error(`${label}: size must be a positive integer (bytes)`);
  }
  if (size > MAX_UPLOAD_BYTES) {
    throw new Error(
      `${label}: size must not exceed ${MAX_UPLOAD_BYTES} bytes (5 MiB), got ${size}`
    );
  }
  return { filename, contentType, size };
}

export function validateUploadCount(count: number): void {
  if (typeof count !== 'number' || !Number.isSafeInteger(count)) {
    throw new Error('upload count must be an integer');
  }
  if (count < 1) {
    throw new Error('upload count must be at least 1');
  }
  if (count > MAX_UPLOAD_FILES) {
    throw new Error(`upload count must not exceed ${MAX_UPLOAD_FILES}`);
  }
}

// --- R2 configuration ----------------------------------------------------------

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  publicUrl: string;
  region?: string;
  endpoint?: string;
}

export function r2ConfigFromEnv(
  env: Record<string, string | undefined>
): R2Config | undefined {
  const accountId = env.R2_ACCOUNT_ID;
  const accessKeyId = env.R2_ACCESS_KEY_ID;
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY;
  const bucket = env.R2_BUCKET;
  const publicUrl = env.R2_PUBLIC_URL;
  if (
    !accountId ||
    !accessKeyId ||
    !secretAccessKey ||
    !bucket ||
    !publicUrl
  ) {
    return undefined;
  }
  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucket,
    publicUrl,
    region: env.R2_REGION || 'auto',
    endpoint: env.R2_ENDPOINT || undefined
  };
}

// --- Presigned uploads ---------------------------------------------------------

export interface PresignedUpload {
  key: string;
  uploadUrl: string;
  publicUrl: string;
  method: 'PUT';
  headers: Record<string, string>;
}

export async function presignUpload(
  metadata: UploadMetadata,
  config: R2Config,
  now: Date = new Date()
): Promise<PresignedUpload> {
  const extension = EXTENSION_BY_CONTENT_TYPE[
    metadata.contentType as (typeof ALLOWED_UPLOAD_TYPES)[number]
  ];
  if (extension === undefined) {
    throw new Error(`unsupported content type: ${metadata.contentType}`);
  }
  const key = `uploads/${crypto.randomUUID()}.${extension}`;

  const endpoint = (config.endpoint ?? `https://${config.accountId}.r2.cloudflarestorage.com`)
    .replace(/\/+$/, '');
  const host = new URL(endpoint).host;
  const region = config.region ?? 'auto';

  const { amzDate, dateStamp } = formatAmzDate(now);
  const credentialScope = `${dateStamp}/${region}/s3/aws4_request`;
  const signedHeaders = 'content-type;host';

  const queryParams: Array<[string, string]> = [
    ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
    ['X-Amz-Credential', `${config.accessKeyId}/${credentialScope}`],
    ['X-Amz-Date', amzDate],
    ['X-Amz-Expires', String(PRESIGN_EXPIRES_SECONDS)],
    ['X-Amz-SignedHeaders', signedHeaders]
  ];
  const canonicalQuery = canonicalQueryString(queryParams);

  const canonicalUri = `/${config.bucket}/${key}`
    .split('/')
    .map((segment) => uriEncode(segment))
    .join('/');
  const canonicalRequest = [
    'PUT',
    canonicalUri,
    canonicalQuery,
    `content-type:${metadata.contentType}`,
    `host:${host}`,
    '',
    signedHeaders,
    'UNSIGNED-PAYLOAD'
  ].join('\n');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    toHex(await sha256(canonicalRequest))
  ].join('\n');

  const kDate = await hmac(`AWS4${config.secretAccessKey}`, dateStamp);
  const kRegion = await hmac(kDate, region);
  const kService = await hmac(kRegion, 's3');
  const kSigning = await hmac(kService, 'aws4_request');
  const signature = toHex(await hmac(kSigning, stringToSign));

  const uploadUrl = `${endpoint}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
  const publicUrl = `${config.publicUrl.replace(/\/+$/, '')}/${key}`;

  return {
    key,
    uploadUrl,
    publicUrl,
    method: 'PUT',
    headers: { 'content-type': metadata.contentType }
  };
}

export async function presignUploads(
  input: unknown,
  env: Record<string, string | undefined>
): Promise<PresignedUpload[]> {
  const metadata = validateUploadMetadata(input);
  const config = r2ConfigFromEnv(env);
  if (config === undefined) {
    throw new Error(
      'R2 upload storage is not configured: set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, ' +
        'R2_SECRET_ACCESS_KEY, R2_BUCKET and R2_PUBLIC_URL'
    );
  }
  return Promise.all(metadata.map((item) => presignUpload(item, config)));
}

// --- SigV4 helpers (Web Crypto only) -------------------------------------------

function formatAmzDate(date: Date): { amzDate: string; dateStamp: string } {
  // 2024-06-01T12:00:00.000Z -> 20240601T120000Z / 20240601
  const amzDate = date
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');
  return { amzDate, dateStamp: amzDate.slice(0, 8) };
}

function uriEncode(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

function canonicalQueryString(params: Array<[string, string]>): string {
  return params
    .map(([name, value]) => [uriEncode(name), uriEncode(value)] as const)
    .sort(([aName, aValue], [bName, bValue]) =>
      aName === bName ? aValue.localeCompare(bValue) : aName.localeCompare(bName)
    )
    .map(([name, value]) => `${name}=${value}`)
    .join('&');
}

async function sha256(data: string): Promise<ArrayBuffer> {
  return crypto.subtle.digest('SHA-256', new TextEncoder().encode(data));
}

async function hmac(
  key: string | Uint8Array,
  data: string
): Promise<Uint8Array> {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    typeof key === 'string' ? new TextEncoder().encode(key) : key,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(data));
  return new Uint8Array(signature);
}

function toHex(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}
