import { getRequestListener } from '@hono/node-server';
import { buildApp } from '../src/app.js';

const app = buildApp({ env: process.env });

export default getRequestListener(app.fetch);
