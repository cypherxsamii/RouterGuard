import { test, expect } from '@playwright/test';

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
