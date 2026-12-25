import { test, expect } from '@playwright/test';

test('invalid authenticator code cannot create a session or open the workspace', async ({ page }) => {
  const user = {
    id: 'invalid-mfa-user',
    name: 'Invalid MFA Test User',
    email: 'invalid-mfa@example.test',
    emailVerified: true,
    twoFactorEnabled: true,
  };
  let challengeIssued = false;
  let sessionActive = false;
  let verificationAttempts = 0;

  await page.route('**/mock-api/api/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const body = request.method() === 'POST'
      ? request.postDataJSON() as Record<string, unknown>
      : null;

    if (path.endsWith('/api/auth/get-session')) {
      await route.fulfill({
        status: 200,
        json: sessionActive
          ? { session: { id: 'invalid-mfa-session', expiresAt: new Date(Date.now() + 60000).toISOString() }, user }
          : { session: null, user: null },
      });
      return;
    }
    if (path.endsWith('/api/auth/sign-in/email')) {
      const valid = body?.email === user.email && body?.password === 'RouterGuard-Test-2026!';
      challengeIssued = valid;
      await route.fulfill({
        status: valid ? 200 : 401,
        json: valid ? { twoFactorRedirect: true } : { message: 'Invalid test credentials.' },
      });
      return;
    }
    if (path.endsWith('/api/auth/two-factor/verify-totp')) {
      verificationAttempts += 1;
      const valid = challengeIssued && body?.code === '654321';
      sessionActive = valid;
      challengeIssued = false;
      await route.fulfill({
        status: valid ? 200 : 400,
        json: valid ? { success: true } : { message: 'Invalid test authenticator code.' },
      });
      return;
    }
    await route.fulfill({ status: 404, json: { message: 'Unexpected API request in invalid MFA test.' } });
  });

  await page.goto('/signin');
  await page.getByLabel('Email address').fill(user.email);
  await page.locator('input[autocomplete="current-password"]').fill('RouterGuard-Test-2026!');
  await page.getByRole('button', { name: 'Sign in to account' }).click();
  await expect(page.getByLabel('Authenticator code')).toBeVisible();
  await page.getByLabel('Authenticator code').fill('000000');
  await page.getByRole('button', { name: 'Verify code' }).click();

  await expect(page.getByLabel('Authenticator code')).toBeVisible();
  expect(verificationAttempts).toBe(1);
  expect(sessionActive).toBe(false);

  await page.goto('/app');
  await expect(page.getByText('Your session is not active.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in to continue' })).toBeVisible();
  expect(sessionActive).toBe(false);
  await expect(page.getByRole('heading', { name: 'Network overview' })).toHaveCount(0);
});
