import { test, expect } from '@playwright/test';

test('workspace rechecks server entitlement on return and relocks expired or revoked plan features', async ({ page }) => {
  const user = {
    id: 'test-user-entitlement-expiry',
    name: 'RouterGuard Expiry Test',
    email: 'entitlement-expiry@example.test',
    emailVerified: true,
  };
  let currentPlan = 'advanced';
  let entitlementRequests = 0;

  await page.route('**/mock-api/api/auth/get-session', async route => {
    await route.fulfill({
      status: 200,
      json: {
        session: { id: 'entitlement-expiry-session', expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString() },
        user,
      },
    });
  });
  await page.route('**/mock-api/api/account/entitlement', async route => {
    entitlementRequests += 1;
    await route.fulfill({
      status: 200,
      headers: { 'cache-control': 'no-store' },
      json: { plan: currentPlan, maxRouters: currentPlan === 'basic' ? 1 : 3 },
    });
  });
  await page.route('**/mock-api/api/network/context', async route => {
    await route.fulfill({ status: 200, json: { publicIp: null, asn: null, asOrganization: null, city: null, region: null, country: null } });
  });

  await page.goto('/app');
  await page.getByRole('button', { name: 'DNS insights' }).click();
  await expect(page.getByRole('heading', { name: 'Add domain policy' })).toBeVisible();

  currentPlan = 'basic';
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));

  await expect(page.getByRole('heading', { name: 'DNS & website controls' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Add domain policy' })).toHaveCount(0);
  expect(entitlementRequests).toBeGreaterThanOrEqual(2);
});
