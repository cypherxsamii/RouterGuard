import { test, expect } from '@playwright/test';

test('a newly redeemed Advanced key unlocks dashboard features from the refreshed server entitlement', async ({ page }) => {
  const user = {
    id: 'test-user-advanced-activation',
    name: 'RouterGuard Advanced Activation Test',
    email: 'advanced-activation@example.test',
    emailVerified: true,
  };
  let entitlementRequests = 0;
  let redeemed = false;

  await page.route('**/mock-api/api/auth/get-session', async route => {
    await route.fulfill({
      status: 200,
      json: {
        session: { id: 'advanced-activation-session', expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString() },
        user,
      },
    });
  });
  await page.route('**/mock-api/api/account/entitlement', async route => {
    entitlementRequests += 1;
    await route.fulfill({
      status: 200,
      headers: { 'cache-control': 'no-store' },
      json: redeemed
        ? { plan: 'advanced', maxRouters: 2, expiresAt: '2027-12-31T23:59:59.000Z', activationId: 'advanced-activation' }
        : { plan: 'basic', maxRouters: 1, expiresAt: null, activationId: null },
    });
  });
  await page.route('**/mock-api/api/activation-keys/redeem', async route => {
    expect(route.request().method()).toBe('POST');
    expect(route.request().postDataJSON()).toEqual({ key: 'RG-' + 'B'.repeat(48) });
    redeemed = true;
    await route.fulfill({ status: 201, json: { status: 'activated', plan: 'advanced', activationId: 'advanced-activation' } });
  });
  await page.route('**/mock-api/api/network/context', async route => {
    await route.fulfill({ status: 200, json: { publicIp: null, asn: null, asOrganization: null, city: null, region: null, country: null } });
  });

  await page.goto('/app');
  await page.getByRole('button', { name: 'Plans & access' }).click();
  await expect(page.getByText(/Current plan: BASIC/)).toBeVisible();
  await page.getByLabel('Activation key').fill('RG-' + 'B'.repeat(48));
  await page.getByRole('button', { name: 'Apply key' }).click();

  await expect(page.getByText('Activation successful. Your ADVANCED plan is active.')).toBeVisible();
  await expect(page.getByText(/Current plan: ADVANCED/)).toBeVisible();
  await page.getByRole('button', { name: 'DNS insights' }).click();
  await expect(page.getByRole('heading', { name: 'Add domain policy' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'DNS & website controls' })).toHaveCount(0);
  expect(entitlementRequests).toBeGreaterThanOrEqual(3);
});
