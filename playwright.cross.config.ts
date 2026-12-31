import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config.ts';

export default defineConfig({
  ...base,
  grepInvert: /incident clip loads in the native player/,
  projects: [
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
});
