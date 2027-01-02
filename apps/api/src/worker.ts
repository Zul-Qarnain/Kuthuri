import { buildApp } from './app.js';
import type { Env } from './config.js';

let app: ReturnType<typeof buildApp> | undefined;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    app ??= buildApp({ env });
    return app.fetch(request);
  }
};
