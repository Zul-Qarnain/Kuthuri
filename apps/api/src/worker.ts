import { buildApp } from './app.js';
import { assertProductionConfig, type Env } from './config.js';

let appPromise: ReturnType<typeof buildApp> | undefined;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (!appPromise) {
      assertProductionConfig(env);
      appPromise = buildApp({ env });
    }
    const app = await appPromise;
    return app.fetch(request);
  }
};
