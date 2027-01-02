import { serve } from '@hono/node-server';
import { buildApp } from './app.js';
import { nodeUploadRoutes } from './node-upload-routes.js';
import { createNodeStore } from './node-store.js';
import { assertProductionConfig } from './config.js';

const env = process.env;
assertProductionConfig(env);
const app = await buildApp({
  env,
  store: await createNodeStore({ databaseUrl: env.DATABASE_URL }),
  uploadRoutes: nodeUploadRoutes()
});
const port = Number(env.PORT) || 8080;

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`Kuthuri API listening on http://localhost:${info.port}`);
});
