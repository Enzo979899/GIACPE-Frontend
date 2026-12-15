import { test as base, expect } from '@playwright/test';
export { expect, type Page } from '@playwright/test';

export const test = base.extend({
  page: async ({ page }, runTest) => {
    const unexpected = new Set<string>();
    await page.route('**/api/**', route => {
      const request = route.request();
      unexpected.add(request.method() + ' ' + new URL(request.url()).pathname);
      return route.fulfill({ status: 501 });
    });
    await runTest(page);
    await page.close();
    expect([...unexpected]).toEqual([]);
  },
});
