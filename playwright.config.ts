import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { defineConfig, devices } from '@playwright/test';

if (existsSync('.env.local')) loadEnvFile('.env.local');

const baseURL = 'http://127.0.0.1:5174';

export default defineConfig({
  testDir: './e2e',
  use: { baseURL },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npm run dev -- --port 5174 --bypass-lock',
    url: baseURL,
    env: { GIACPE_VITE_CACHE: 'node_modules/.vite-playwright', GIACPE_BACKEND_URL: 'http://127.0.0.1:1' },
  },
});
