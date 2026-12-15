import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config.ts';

export default defineConfig({
  ...base,
  testMatch: '**/mobile.spec.ts',
  projects: [
    { name: 'android-emulated', use: { ...devices['Pixel 7'] } },
    { name: 'ios-emulated', use: { ...devices['iPhone 13'] } },
  ],
});
