import { serve } from '@hono/node-server';
import { buildApp } from './app.js';

const app = buildApp({ env: process.env });
const port = Number(process.env.PORT) || 8080;

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`Kuthuri API listening on http://localhost:${info.port}`);
});
