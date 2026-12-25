import { test, expect } from '@playwright/test';

test('password recovery request stays generic and a valid reset returns to sign-in', async ({ page }) => {
  let requestedEmail = '';
  let resetPayload: Record<string, unknown> | null = null;

  await page.route('**/mock-api/api/auth/request-password-reset', async route => {
    requestedEmail = String(route.request().postDataJSON()?.email ?? '');
    await route.fulfill({ status: 200, json: { status: true } });
  });
  await page.route('**/mock-api/api/auth/reset-password', async route => {
    resetPayload = route.request().postDataJSON() as Record<string, unknown>;
    await route.fulfill({ status: 200, json: { status: true } });
  });

  await page.goto('/signin');
  await page.getByRole('button', { name: 'Forgot password?' }).click();
  await page.getByLabel('Email address').fill('reset-user@example.test');
  await page.getByRole('button', { name: 'Send reset link' }).click();

  await expect(page.getByRole('status')).toContainText('If an account exists for that email');
  expect(requestedEmail).toBe('reset-user@example.test');
  await expect(page.getByRole('button', { name: 'Go to login' })).toBeVisible();

  await page.goto('/reset-password?token=single-use-test-token');
  await page.getByRole('textbox', { name: 'New password', exact: true }).fill('RouterGuard-Reset-2026!');
  await page.getByLabel('Confirm new password').fill('RouterGuard-Reset-2026!');
  await page.getByRole('button', { name: 'Reset password' }).click();

  await expect(page.getByRole('status')).toContainText('Your password has been reset');
  expect(resetPayload).toEqual({
    newPassword: 'RouterGuard-Reset-2026!',
    token: 'single-use-test-token',
  });
  await page.getByRole('button', { name: 'Go to login' }).click();
  await expect.poll(() => new URL(page.url()).pathname).toBe('/signin');
});

test('expired password-reset token keeps the user out of the success state', async ({ page }) => {
  await page.route('**/mock-api/api/auth/reset-password', async route => {
    await route.fulfill({
      status: 400,
      json: { message: 'This password-reset link is invalid or has expired.' },
    });
  });

  await page.goto('/reset-password?token=expired-test-token');
  await page.getByRole('textbox', { name: 'New password', exact: true }).fill('RouterGuard-Reset-2026!');
  await page.getByLabel('Confirm new password').fill('RouterGuard-Reset-2026!');
  await page.getByRole('button', { name: 'Reset password' }).click();

  await expect(page.getByRole('alert')).toContainText('invalid or has expired');
  await expect(page.getByRole('button', { name: 'Go to login' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Reset password' })).toBeVisible();
});
