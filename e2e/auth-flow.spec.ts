import { test, expect } from '@playwright/test';

test('OTP signup, password setup, MFA sign-in, workspace access and logout', async ({ page }) => {
  const user = {
    id: 'test-user-otp-mfa',
    name: 'RouterGuard Test User',
    email: 'e2e-user@example.test',
    emailVerified: true,
    twoFactorEnabled: false,
  };
  const session = { id: 'test-session-otp-mfa', expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString() };
  let otpSent = false;
  let passwordCreated = false;
  let sessionActive = false;
  let mfaChallenge = false;
  const requests: Array<{ path: string; body: Record<string, unknown> | null }> = [];

  await page.route('**/mock-api/api/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const body = request.method() === 'POST'
      ? request.postDataJSON() as Record<string, unknown>
      : null;
    requests.push({ path, body });

    if (path.endsWith('/api/auth/get-session')) {
      await route.fulfill({
        status: 200,
        json: sessionActive ? { session, user } : { session: null, user: null },
      });
      return;
    }
    if (path.endsWith('/api/auth/email-otp/send-verification-otp')) {
      otpSent = body?.type === 'sign-in' && body?.email === user.email;
      await route.fulfill({ status: otpSent ? 200 : 400, json: otpSent ? {} : { message: 'Unexpected signup OTP request.' } });
      return;
    }
    if (path.endsWith('/api/auth/sign-in/email-otp')) {
      const valid = otpSent && body?.email === user.email && body?.otp === '123456' && body?.name === user.name;
      sessionActive = valid;
      await route.fulfill({ status: valid ? 200 : 400, json: valid ? { user } : { message: 'Invalid test OTP.' } });
      return;
    }
    if (path.endsWith('/api/account/set-password')) {
      const valid = otpSent && sessionActive && typeof body?.newPassword === 'string' && String(body.newPassword).length >= 12;
      passwordCreated = valid;
      await route.fulfill({ status: valid ? 200 : 400, json: valid ? { success: true } : { message: 'Password setup requires verified signup.' } });
      return;
    }
    if (path.endsWith('/api/auth/sign-in/email')) {
      const valid = passwordCreated && body?.email === user.email && body?.password === 'RouterGuard-Test-2026!';
      const requiresMfa = valid && user.twoFactorEnabled === true;
      mfaChallenge = requiresMfa;
      if (valid && !requiresMfa) sessionActive = true;
      await route.fulfill({
        status: valid ? 200 : 401,
        json: valid ? (requiresMfa ? { twoFactorRedirect: true } : { user }) : { message: 'Invalid test credentials.' },
      });
      return;
    }
    if (path.endsWith('/api/auth/two-factor/verify-totp')) {
      const valid = mfaChallenge && body?.code === '654321';
      sessionActive = valid;
      mfaChallenge = false;
      await route.fulfill({ status: valid ? 200 : 400, json: valid ? { success: true } : { message: 'Invalid test authenticator code.' } });
      return;
    }
    if (path.endsWith('/api/auth/sign-out')) {
      sessionActive = false;
      mfaChallenge = false;
      await route.fulfill({ status: 200, json: { success: true } });
      return;
    }

    await route.fulfill({ status: 404, json: { message: 'Unexpected API request in auth E2E test.' } });
  });

  await page.goto('/signup');
  await page.getByLabel('Full name').fill(user.name);
  await page.getByLabel('Email address').fill(user.email);
  await page.getByRole('button', { name: 'Send verification code' }).click();
  await expect(page.getByLabel('Email verification code')).toBeVisible();
  await page.getByLabel('Email verification code').fill('123456');
  await page.getByRole('button', { name: 'Verify email' }).click();
  await expect(page.getByLabel('Create password')).toBeVisible();
  await page.getByLabel('Create password').fill('RouterGuard-Test-2026!');
  await page.getByLabel('Confirm password').fill('RouterGuard-Test-2026!');
  await page.getByRole('button', { name: 'Complete account' }).click();

  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole('heading', { name: 'Network overview' })).toBeVisible();

  await page.getByRole('button', { name: /Open account settings/ }).click();
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('button', { name: 'Sign in to account' })).toBeVisible();

  // Model a user who enables authenticator MFA after completing public signup.
  user.twoFactorEnabled = true;
  // Sign-out already redirects to /signin; wait for that navigation instead of starting a competing goto.
  await expect(page).toHaveURL(/\/signin$/);
  await page.getByLabel('Email address').fill(user.email);
  await page.locator('input[autocomplete="current-password"]').fill('RouterGuard-Test-2026!');
  await page.getByRole('button', { name: 'Sign in to account' }).click();
  await expect(page.getByLabel('Authenticator code')).toBeVisible();
  await page.getByLabel('Authenticator code').fill('654321');
  await page.getByRole('button', { name: 'Verify code' }).click();

  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole('heading', { name: 'Network overview' })).toBeVisible();
  expect(requests.some(item => item.path.endsWith('/api/auth/email-otp/send-verification-otp'))).toBeTruthy();
  expect(requests.some(item => item.path.endsWith('/api/account/set-password'))).toBeTruthy();
  expect(requests.some(item => item.path.endsWith('/api/auth/sign-in/email'))).toBeTruthy();
  expect(requests.some(item => item.path.endsWith('/api/auth/two-factor/verify-totp'))).toBeTruthy();

  await page.getByRole('button', { name: /Open account settings/ }).click();
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('button', { name: 'Sign in to account' })).toBeVisible();
});


test('invalid signup OTP cannot establish a session or start password setup', async ({ page }) => {
  let otpSent = false;
  let sessionActive = false;
  let passwordSetupAttempted = false;

  await page.route('**/mock-api/api/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const body = request.method() === 'POST'
      ? request.postDataJSON() as Record<string, unknown>
      : null;

    if (path.endsWith('/api/auth/get-session')) {
      await route.fulfill({ status: 200, json: sessionActive ? { session: { id: 'invalid-otp-session', expiresAt: new Date(Date.now() + 60000).toISOString() }, user: { id: 'invalid-otp-user', email: 'invalid-otp@example.test', emailVerified: true } } : { session: null, user: null } });
      return;
    }
    if (path.endsWith('/api/auth/email-otp/send-verification-otp')) {
      otpSent = body?.type === 'sign-in' && body?.email === 'invalid-otp@example.test';
      await route.fulfill({ status: otpSent ? 200 : 400, json: otpSent ? {} : { message: 'Unexpected OTP request.' } });
      return;
    }
    if (path.endsWith('/api/auth/sign-in/email-otp')) {
      sessionActive = false;
      await route.fulfill({ status: otpSent ? 400 : 401, json: { message: 'Invalid test OTP.' } });
      return;
    }
    if (path.endsWith('/api/account/set-password')) {
      passwordSetupAttempted = true;
      await route.fulfill({ status: sessionActive ? 200 : 401, json: { message: 'Verified OTP session required.' } });
      return;
    }

    await route.fulfill({ status: 404, json: { message: 'Unexpected API request in invalid OTP test.' } });
  });

  await page.goto('/signup');
  await page.getByLabel('Full name').fill('Invalid OTP Test');
  await page.getByLabel('Email address').fill('invalid-otp@example.test');
  await page.getByRole('button', { name: 'Send verification code' }).click();
  await page.getByLabel('Email verification code').fill('000000');
  await page.getByRole('button', { name: 'Verify email' }).click();

  await expect(page).toHaveURL(/\/signup$/);
  expect(sessionActive).toBe(false);
  expect(passwordSetupAttempted).toBe(false);
});


test('password sign-in without enabled MFA establishes a session without a TOTP challenge', async ({ page }) => {
  const user = {
    id: 'test-user-no-mfa',
    name: 'RouterGuard No-MFA User',
    email: 'no-mfa@example.test',
    emailVerified: true,
    twoFactorEnabled: false,
  };
  let sessionActive = false;
  const requests: string[] = [];

  await page.route('**/mock-api/api/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const body = request.method() === 'POST'
      ? request.postDataJSON() as Record<string, unknown>
      : null;
    requests.push(path);

    if (path.endsWith('/api/auth/get-session')) {
      await route.fulfill({
        status: 200,
        json: sessionActive
          ? { session: { id: 'no-mfa-session', expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString() }, user }
          : { session: null, user: null },
      });
      return;
    }
    if (path.endsWith('/api/auth/sign-in/email')) {
      const valid = body?.email === user.email && body?.password === 'RouterGuard-No-MFA-2026!';
      sessionActive = valid;
      await route.fulfill({
        status: valid ? 200 : 401,
        json: valid ? { user, session: { id: 'no-mfa-session' } } : { message: 'Invalid test credentials.' },
      });
      return;
    }
    if (path.endsWith('/api/auth/sign-out')) {
      sessionActive = false;
      await route.fulfill({ status: 200, json: { success: true } });
      return;
    }

    await route.fulfill({ status: 404, json: { message: 'Unexpected API request in no-MFA test.' } });
  });

  await page.goto('/signin');
  await page.getByLabel('Email address').fill(user.email);
  await page.locator('input[autocomplete="current-password"]').fill('RouterGuard-No-MFA-2026!');
  await page.getByRole('button', { name: 'Sign in to account' }).click();

  await expect(page).toHaveURL(url => url.endsWith('/app'));
  await expect(page.getByRole('heading', { name: 'Network overview' })).toBeVisible();
  await expect(page.getByLabel('Authenticator code')).toHaveCount(0);
  expect(requests.some(path => path.endsWith('/api/auth/two-factor/verify-totp'))).toBe(false);
});
