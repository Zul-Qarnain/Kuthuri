import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readLocalUpload, saveLocalUploads } from './local-uploads.js';
import { uploadRoutes, type LocalUploadRuntime } from './routes/uploads.js';

/** Node/Vercel upload routes with statically traceable filesystem imports. */
export function nodeUploadRoutes() {
  const runtime: LocalUploadRuntime = {
    save: saveLocalUploads,
    read: readLocalUpload,
    directory: (env) => env.UPLOAD_DIR || join(tmpdir(), 'kuthuri-uploads')
  };
  return uploadRoutes(runtime);
}
