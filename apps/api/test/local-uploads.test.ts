import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { readLocalUpload, saveLocalUploads } from '../src/local-uploads';

const directories: string[] = [];

afterEach(async () => {
  await Promise.all(directories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

describe('local disk uploads', () => {
  it('writes validated files and reads them back with their content type', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'kuthuri-upload-test-'));
    directories.push(directory);
    const file = new File([new Uint8Array([1, 2, 3])], 'photo.png', { type: 'image/png' });
    const [upload] = await saveLocalUploads([file], directory, 'http://localhost:8080/api/v1/uploads/files');

    expect(upload?.key).toMatch(/\.png$/);
    expect(upload?.url).toBe(`http://localhost:8080/api/v1/uploads/files/${upload!.key}`);
    const stored = await readLocalUpload(directory, upload!.key);
    expect(stored?.contentType).toBe('image/png');
    expect(new Uint8Array(stored!.bytes)).toEqual(new Uint8Array([1, 2, 3]));
  });

  it('does not serve path traversal or absolute keys', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'kuthuri-upload-test-'));
    directories.push(directory);
    for (const key of ['../secret.png', '../../secret.png', '/etc/passwd.png', '..\\secret.png']) {
      expect(await readLocalUpload(directory, key)).toBeUndefined();
    }
  });
});
