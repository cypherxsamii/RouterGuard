import { test, expect } from '@playwright/test';

test('a completed activation event wins over a slower stale initial entitlement response', async ({ page }) => {
  const user = {
    id: 'test-user-entitlement-race',
    name: 'RouterGuard Entitlement Test',
    email: 'entitlement-race@example.test',
    emailVerified: true,
  };
  let releaseEntitlement!: () => void;
  let markEntitlementRequested!: () => void;
  const entitlementGate = new Promise<void>(resolve => { releaseEntitlement = resolve; });
  const entitlementRequested = new Promise<void>(resolve => { markEntitlementRequested = resolve; });

  await page.route('**/mock-api/api/auth/get-session', async route => {
    await route.fulfill({
      status: 200,
      json: {
        session: { id: 'entitlement-session', expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString() },
        user,
      },
    });
  });
  await page.route('**/mock-api/api/account/entitlement', async route => {
    markEntitlementRequested();
    await entitlementGate;
    await route.fulfill({ status: 200, json: { plan: 'basic', maxRouters: 1 } });
  });
  await page.route('**/mock-api/api/network/context', async route => {
    await route.fulfill({ status: 200, json: { publicIp: null, asn: null, asOrganization: null, city: null, region: null, country: null } });
  });

  await page.goto('/app');
  await entitlementRequested;
  await expect(page.getByRole('heading', { name: 'Network overview' })).toBeVisible();

  await page.evaluate(() => {
    window.dispatchEvent(new CustomEvent('routerguard:entitlement-updated', { detail: { plan: 'advanced' } }));
  });
  releaseEntitlement();

  await page.getByRole('button', { name: 'DNS insights' }).click();
  await expect(page.getByRole('heading', { name: 'Add domain policy' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'DNS & website controls' })).toHaveCount(0);
});
