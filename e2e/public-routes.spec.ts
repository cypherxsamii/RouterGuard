import { test, expect } from '@playwright/test';

test('public user routes load in a real browser without runtime errors', async ({ page }) => {
  const runtimeErrors: string[] = [];
  page.on('pageerror', error => runtimeErrors.push(error.message));

  for (const path of ['/', '/signin', '/signup', '/reset-password']) {
    const response = await page.goto(path);
    expect(response, `expected ${path} to return a document`).not.toBeNull();
    expect(response!.status(), `${path} should be served successfully`).toBe(200);

    const app = page.locator('#root');
    await expect(app).not.toBeEmpty();
    await expect(page.getByText('404 · Page not found')).toHaveCount(0);
  }

  expect(runtimeErrors).toEqual([]);
});

test('preview authentication stays isolated from the production account API', async ({ page }) => {
  const productionApiRequests: string[] = [];
  page.on('request', request => {
    if (request.url().startsWith('https://routerguard.noreplylumichatai.workers.dev/')) {
      productionApiRequests.push(request.url());
    }
  });

  await page.goto('/signup');
  await expect(page.locator('#root')).not.toBeEmpty();
  expect(productionApiRequests).toEqual([]);
});
