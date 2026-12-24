import { test, expect, type Page } from '@playwright/test';

const validUser = {
  id: 'test-user-session-guard',
  name: 'RouterGuard Session Test',
  email: 'session-guard@example.test',
  emailVerified: true,
};

const future = new Date(Date.now() + 60 * 60 * 1000).toISOString();
const past = new Date(Date.now() - 60 * 1000).toISOString();

const invalidSessions = [
  {
    name: 'missing session',
    response: { session: null, user: null },
  },
  {
    name: 'expired session',
    response: {
      session: { id: 'expired-session', expiresAt: past },
      user: validUser,
    },
  },
  {
    name: 'unverified email',
    response: {
      session: { id: 'unverified-session', expiresAt: future },
      user: { ...validUser, emailVerified: false },
    },
  },
  {
    name: 'missing user identity',
    response: {
      session: { id: 'orphan-session', expiresAt: future },
      user: { ...validUser, id: '' },
    },
  },
];

for (const scenario of invalidSessions) {
  test(`/app rejects ${scenario.name}`, async ({ page }) => {
    await page.route('**/mock-api/api/auth/get-session', async route => {
      await route.fulfill({ status: 200, json: scenario.response });
    });

    await page.goto('/app');

    await expect(page.getByText('Your session is not active.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign in to continue' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Network overview' })).toHaveCount(0);
  });
}

test('/app does not render protected content when the account API is unavailable', async ({ page }) => {
  await page.route('**/mock-api/api/auth/get-session', async route => {
    await route.fulfill({ status: 503, json: { message: 'Service unavailable' } });
  });

  await page.goto('/app');

  await expect(page.getByRole('heading', { name: 'Workspace unavailable' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Back to login' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Network overview' })).toHaveCount(0);
});


async function mockAdminPortalApi(page: Page, role: 'admin' | 'user') {
  let mfaChallenge = false;
  let sessionActive = false;
  const requests: string[] = [];

  await page.route('**/mock-api/api/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const body = request.method() === 'POST'
      ? request.postDataJSON() as Record<string, unknown>
      : null;
    requests.push(path);

    if (path.endsWith('/api/auth/sign-in/email')) {
      const valid = body?.email === 'admin-e2e@example.test' && body?.password === 'RouterGuard-Admin-Test-2026!';
      mfaChallenge = valid;
      await route.fulfill({ status: valid ? 200 : 401, json: valid ? { twoFactorRedirect: true } : { message: 'Invalid test credentials.' } });
      return;
    }
    if (path.endsWith('/api/auth/two-factor/verify-totp')) {
      const valid = mfaChallenge && body?.code === '654321';
      if (valid) {
        sessionActive = true;
        mfaChallenge = false;
      }
      await route.fulfill({ status: valid ? 200 : 400, json: valid ? { success: true } : { message: 'Invalid authenticator code.' } });
      return;
    }
    if (path.endsWith('/api/admin/status')) {
      const valid = sessionActive && role === 'admin';
      await route.fulfill({ status: valid ? 200 : 403, json: valid ? { isAdmin: true } : { error: 'Verified administrator access required.' } });
      return;
    }
    if (path.endsWith('/api/admin/activation-keys')) {
      await route.fulfill({ status: 200, json: { keys: [] } });
      return;
    }
    if (path.endsWith('/api/admin/users')) {
      await route.fulfill({ status: 200, json: { users: [] } });
      return;
    }
    if (path.endsWith('/api/admin/audit-events')) {
      await route.fulfill({ status: 200, json: { events: [] } });
      return;
    }
    if (path.endsWith('/api/auth/sign-out')) {
      sessionActive = false;
      mfaChallenge = false;
      await route.fulfill({ status: 200, json: { success: true } });
      return;
    }

    await route.fulfill({ status: 404, json: { error: 'Unexpected admin E2E API request.' } });
  });

  return requests;
}

test('administrator portal requires MFA and server admin verification before showing the control center', async ({ page }) => {
  const requests = await mockAdminPortalApi(page, 'admin');
  await page.goto('/signin');
  await page.getByLabel('Admin email').fill('admin-e2e@example.test');
  await page.locator('input[autocomplete="current-password"]').fill('RouterGuard-Admin-Test-2026!');
  await page.getByRole('button', { name: 'Continue securely' }).click();

  await expect(page.getByLabel('Authenticator code')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Administration' })).toHaveCount(0);
  await page.getByLabel('Authenticator code').fill('000000');
  await page.getByRole('button', { name: 'Verify and continue' }).click();
  await expect(page.getByRole('alert')).toContainText('Invalid authenticator code.');
  await expect(page.getByRole('heading', { name: 'Administration' })).toHaveCount(0);

  await page.getByLabel('Authenticator code').fill('654321');
  await page.getByRole('button', { name: 'Verify and continue' }).click();
  await expect(page.getByRole('heading', { name: 'Administration' })).toBeVisible();
  await expect(page.getByText('SERVER VERIFIED · MFA')).toBeVisible();
  expect(requests.some(path => path.endsWith('/api/admin/status'))).toBeTruthy();

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByLabel('Admin email')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Administration' })).toHaveCount(0);
});

test('a non-admin account remains outside the admin workspace even after MFA succeeds', async ({ page }) => {
  const requests = await mockAdminPortalApi(page, 'user');
  await page.goto('/signin');
  await page.getByLabel('Admin email').fill('admin-e2e@example.test');
  await page.locator('input[autocomplete="current-password"]').fill('RouterGuard-Admin-Test-2026!');
  await page.getByRole('button', { name: 'Continue securely' }).click();
  await expect(page.getByLabel('Authenticator code')).toBeVisible();
  await page.getByLabel('Authenticator code').fill('654321');
  await page.getByRole('button', { name: 'Verify and continue' }).click();

  await expect(page.getByText('Sign in with an authorized administrator account.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Administration' })).toHaveCount(0);
  expect(requests.some(path => path.endsWith('/api/admin/status'))).toBeTruthy();
  expect(requests.some(path => path.endsWith('/api/admin/activation-keys'))).toBeFalsy();
});
