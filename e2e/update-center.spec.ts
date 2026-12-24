import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';

test('Update Center separates stable and pre-release channels without auto-installing', async ({ page }) => {
  const packageMetadata = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };
  const user = {
    id: 'update-center-user',
    name: 'RouterGuard Update Test',
    email: 'update-center@example.test',
    emailVerified: true,
  };
  await page.route('**/mock-api/api/auth/get-session', async route => {
    await route.fulfill({
      status: 200,
      json: {
        session: { id: 'update-center-session', expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString() },
        user,
      },
    });
  });
  await page.route('**/mock-api/api/account/entitlement', async route => {
    await route.fulfill({ status: 200, json: { plan: 'basic', maxRouters: 1 } });
  });
  await page.route('**/mock-api/api/network/context', async route => {
    await route.fulfill({ status: 200, json: { publicIp: null, asn: null, asOrganization: null, city: null, region: null, country: null } });
  });
  await page.route('https://api.github.com/repos/cypherxsamii/RouterGuard/releases**', async route => {
    await route.fulfill({
      status: 200,
      json: [
        { tag_name: 'v1.1.0-beta.1', name: 'RouterGuard 1.1.0 Beta 1', html_url: 'https://github.com/cypherxsamii/RouterGuard/releases/tag/v1.1.0-beta.1', body: 'Beta notes', published_at: '2026-12-24T12:00:00Z', prerelease: true, draft: false },
        { tag_name: 'v1.3.0-alpha.1', name: 'RouterGuard 1.3.0 Alpha 1', html_url: 'https://github.com/cypherxsamii/RouterGuard/releases/tag/v1.3.0-alpha.1', body: 'Newer prerelease version published earlier', published_at: '2026-12-19T12:00:00Z', prerelease: true, draft: false },
        { tag_name: 'v1.0.0', name: 'RouterGuard 1.0.0', html_url: 'https://github.com/cypherxsamii/RouterGuard/releases/tag/v1.0.0', body: 'Stable notes', published_at: '2026-12-23T12:00:00Z', prerelease: false, draft: false },
        { tag_name: 'v1.2.0', name: 'RouterGuard 1.2.0', html_url: 'https://github.com/cypherxsamii/RouterGuard/releases/tag/v1.2.0', body: 'Newer version published earlier', published_at: '2026-12-20T12:00:00Z', prerelease: false, draft: false },
      ],
    });
  });

  await page.goto('/app');
  await expect(page.getByRole('heading', { name: 'Network overview' })).toBeVisible();
  await page.getByRole('button', { name: 'Updates' }).click();
  await expect(page.getByRole('heading', { name: 'RouterGuard 1.2.0' })).toBeVisible();
  await expect(page.locator('.update-current b')).toHaveText('v' + packageMetadata.version);

  await page.getByLabel('Update channel').selectOption('prerelease');
  await expect(page.getByRole('heading', { name: 'RouterGuard 1.3.0 Alpha 1' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Install update/ })).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('routerguard-update-channel'))).toBe('prerelease');
});
