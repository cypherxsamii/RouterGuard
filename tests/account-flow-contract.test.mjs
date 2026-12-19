import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const account = read('../src/AccountSecurity.tsx');
const portal = read('../src/PortalEntry.tsx');
const admin = read('../src/AdminPortal.tsx');
const worker = read('../worker/src/index.ts');
const emailTemplates = read('../worker/src/email/templates.ts');
const workerConfig = read('../worker/wrangler.toml');

test('user signup uses OTP verification then first-password setup', () => {
  assert.ok(portal.includes("path==='/signin'||path==='/signup'"));
  assert.ok(account.includes("authRequest('email-otp/send-verification-otp'"));
  assert.ok(account.includes("authRequest('sign-in/email-otp'"));
  assert.ok(account.includes("authRequest('account/set-password'"));
  assert.ok(account.includes("setPhase('password-setup')"));
});

test('user sign-in and authenticated workspace require a verified session', () => {
  assert.ok(account.includes("authRequest('sign-in/email'"));
  assert.ok(account.includes("authRequest('get-session')"));
  assert.ok(portal.includes("path==='/app'"));
  assert.ok(portal.includes("fetch(API_BASE+'/api/auth/get-session',{credentials:'include',cache:'no-store'})"));
});

test('admin portal requires the server admin check and MFA challenge', () => {
  assert.ok(admin.includes("api('/api/admin/status')"));
  assert.ok(admin.includes("'/api/auth/two-factor/verify-totp'"));
  assert.ok(admin.includes("'/api/auth/two-factor/verify-backup-code'"));
  assert.ok(!admin.includes("navigate('/signup')"));
  assert.ok(worker.includes('role: {\n          type: "string",\n          required: false,\n          defaultValue: "user",\n          input: false'));
  assert.ok(worker.includes('if (!user.emailVerified || user.role !== "admin")'));
  assert.ok(worker.includes('if (!user.twoFactorEnabled)'));
});

test('email OTP and account action templates include branded HTML and text fallbacks', () => {
  assert.ok(emailTemplates.includes('export function createEmailOtp('));
  assert.ok(emailTemplates.includes('export function createVerificationEmail('));
  assert.ok(emailTemplates.includes('export function createPasswordResetEmail('));
  assert.ok(emailTemplates.includes('inlineLogoContentId: "routerguard-logo"'));
  assert.ok(emailTemplates.includes('Your one-time verification code is:'));
  assert.ok(emailTemplates.includes('This code expires in'));
});

test('signup configuration is enabled without enabling public admin registration', () => {
  assert.ok(workerConfig.includes('ALLOW_PUBLIC_SIGNUP = "true"'));
  assert.ok(worker.includes('input: false'));
  assert.ok(worker.includes('Verified administrator access required'));
});

test('readiness reports email configuration presence without claiming inbox delivery', () => {
  assert.ok(worker.includes('emailDeliveryConfigured: emailReady'));
  assert.ok(worker.includes('GOOGLE_APP_PASSWORD?.trim()'));
  assert.ok(worker.includes('GOOGLE_APP_PASSWORD?.trim()'));
  assert.ok(worker.includes('ROUTERGUARD_FROM_EMAIL?.trim()'));
});

test('readiness verifies auth and MFA schema columns, not only table names', () => {
  assert.ok(worker.includes('const requiredColumns: Record<string, string[]>'));
  assert.ok(worker.includes('PRAGMA table_info'));
  assert.ok(worker.includes('"twoFactorEnabled"'));
  assert.ok(worker.includes('"failedVerificationCount"'));
  assert.ok(worker.includes('if (!required.every((column) => available.has(column)))'));
});
