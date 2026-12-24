import { test, expect } from '@playwright/test';

test('mobile workspace navigation and Advanced feature access fit the viewport', async ({ page }) => {
  const user = {
    id: 'mobile-workspace-user',
    name: 'Mobile RouterGuard User',
    email: 'mobile-workspace@example.test',
    emailVerified: true,
  };

  await page.route('**/mock-api/api/auth/get-session', async route => {
    await route.fulfill({
      status: 200,
      json: {
        session: { id: 'mobile-session', expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString() },
        user,
      },
    });
  });
  await page.route('**/mock-api/api/account/entitlement', async route => {
    await route.fulfill({ status: 200, json: { plan: 'advanced', maxRouters: 2 } });
  });
  await page.route('**/mock-api/api/network/context', async route => {
    await route.fulfill({ status: 200, json: { publicIp: null, asn: null, asOrganization: null, city: null, region: null, country: null } });
  });

  await page.goto('/app');
  await expect(page.getByRole('heading', { name: 'Network overview' })).toBeVisible();
  const fitsViewport = async () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  await expect.poll(fitsViewport).toBe(true);

  await page.getByRole('button', { name: 'Open navigation' }).click();
  await expect(page.getByRole('navigation', { name: 'Workspace navigation' })).toBeVisible();
  await page.getByRole('button', { name: 'DNS insights' }).click();
  await expect(page.getByRole('heading', { name: 'Add domain policy' })).toBeVisible();
  await expect.poll(fitsViewport).toBe(true);
});
