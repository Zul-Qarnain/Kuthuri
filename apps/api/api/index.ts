import { getRequestListener } from '@hono/node-server';
import { buildApp } from '../src/app.js';
import { nodeUploadRoutes } from '../src/node-upload-routes.js';
import { createNodeStore } from '../src/node-store.js';
import { assertProductionConfig } from '../src/config.js';

const env = process.env;
assertProductionConfig(env);
const app = await buildApp({
  env,
  store: await createNodeStore({ databaseUrl: env.DATABASE_URL }),
  uploadRoutes: nodeUploadRoutes()
});

export default getRequestListener(app.fetch);
