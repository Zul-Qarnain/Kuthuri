import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { validateUploadMetadata } from './uploads.js';

const EXTENSION_BY_TYPE: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp'
};
const SAFE_KEY = /^[a-f0-9-]+\.(?:jpg|png|webp)$/i;

export interface LocalUpload {
  key: string;
  url: string;
}

export interface StoredUpload {
  bytes: Uint8Array;
  contentType: string;
}

/** Save files outside the repository; the route supplies the temp directory. */
export async function saveLocalUploads(
  files: File[],
  directory: string,
  publicBaseUrl: string
): Promise<LocalUpload[]> {
  validateUploadMetadata(
    files.map((file) => ({ filename: file.name, contentType: file.type, size: file.size }))
  );
  await mkdir(directory, { recursive: true });
  const base = publicBaseUrl.replace(/\/+$/, '');
  return Promise.all(
    files.map(async (file) => {
      const extension = EXTENSION_BY_TYPE[file.type];
      if (!extension) throw new Error(`unsupported content type: ${file.type}`);
      const key = `${crypto.randomUUID()}.${extension}`;
      await writeFile(join(directory, key), new Uint8Array(await file.arrayBuffer()));
      return { key, url: `${base}/${key}` };
    })
  );
}

/** Read a local upload only when the key is a simple generated filename. */
export async function readLocalUpload(
  directory: string,
  key: string
): Promise<StoredUpload | undefined> {
  if (!SAFE_KEY.test(key)) return undefined;
  const extension = key.split('.').pop()?.toLowerCase();
  const contentType = Object.entries(EXTENSION_BY_TYPE).find(([, value]) => value === extension)?.[0];
  if (!contentType) return undefined;
  const baseDirectory = resolve(directory);
  const fullPath = resolve(baseDirectory, key);
  const relativePath = relative(baseDirectory, fullPath);
  if (
    !relativePath ||
    relativePath === '..' ||
    relativePath.startsWith(`..${sep}`) ||
    isAbsolute(relativePath)
  ) {
    return undefined;
  }
  try {
    return { bytes: await readFile(fullPath), contentType };
  } catch {
    return undefined;
  }
}
