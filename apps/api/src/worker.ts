import { buildApp } from './app.js';
import { assertProductionConfig, type Env } from './config.js';
import { createWorkerStore } from './worker-store.js';

let appPromise: ReturnType<typeof buildApp> | undefined;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (!appPromise) {
      assertProductionConfig(env);
      const store = await createWorkerStore({ databaseUrl: env.DATABASE_URL });
      appPromise = buildApp({ env, store });
    }
    const app = await appPromise;
    return app.fetch(request);
  }
};
