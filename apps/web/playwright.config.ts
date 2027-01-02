import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:5173',
    headless: true,
    trace: 'retain-on-failure'
  },
  webServer: [
    {
      command: 'npm --prefix ../api run dev',
      url: 'http://127.0.0.1:8080/api/v1/health',
      reuseExistingServer: true,
      env: {
        KUTHURI_DEV_OTP: '1',
        KUTHURI_JWT_SECRET: 'playwright-development-secret'
      }
    },
    {
      command:
        'env -u HTTP_PROXY -u HTTPS_PROXY -u ALL_PROXY -u http_proxy -u https_proxy -u all_proxy NODE_USE_ENV_PROXY=0 API_URL=http://localhost:8080 npm run dev -- --host 127.0.0.1',
      url: 'http://127.0.0.1:5173',
      reuseExistingServer: true
    }
  ]
});
