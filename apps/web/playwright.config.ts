import { defineConfig } from '@playwright/test';
import path from 'node:path';

const pythonBin =
  process.platform === 'win32'
    ? path.resolve(__dirname, '../ai/.venv/Scripts/python.exe')
    : 'python3';

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'on-first-retry',
  },
  webServer: [
    {
      command: `"${pythonBin}" -m uvicorn app.main:app --host 127.0.0.1 --port 8000`,
      cwd: path.resolve(__dirname, '../ai'),
      url: 'http://127.0.0.1:8000/healthz',
      reuseExistingServer: false,
      timeout: 30_000,
      env: {
        AI_STORE_MODE: 'memory',
        LLM_PROVIDER: 'mock',
        INTERNAL_SERVICE_SECRET: 'dev-only-internal-service-secret-32chars',
      },
    },
    {
      command: 'node dist/server.js',
      cwd: path.resolve(__dirname, '../api'),
      url: 'http://localhost:4000/healthz',
      reuseExistingServer: false,
      timeout: 30_000,
      env: {
        NODE_ENV: 'test',
        EDUSPHERE_STORE_MODE: 'memory',
        API_PORT: '4000',
        CORS_ORIGIN: 'http://localhost:3000',
        AI_SERVICE_URL: 'http://127.0.0.1:8000',
        INTERNAL_SERVICE_SECRET: 'dev-only-internal-service-secret-32chars',
        JWT_ACCESS_SECRET: 'dev-only-access-secret-change-in-production-32chars',
        COOKIE_SECURE: 'false',
      },
    },
    {
      command: 'npx next start -p 3000',
      cwd: path.resolve(__dirname),
      url: 'http://localhost:3000',
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        NEXT_PUBLIC_API_URL: 'http://localhost:4000/api/v1',
      },
    },
  ],
});
