import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const worker = readFileSync(new URL('../worker/src/index.ts', import.meta.url), 'utf8');

test('disabled accounts are rejected before password authentication', () => {
  const loginGuard = worker.indexOf('const loginPath = url.pathname === "/api/auth/sign-in/email"');
  const authHandler = worker.indexOf('const response = await auth.handler(request)', loginGuard);
  const disabledLookup = worker.indexOf('SELECT c.status FROM account_access_controls c JOIN user u ON u.id=c.account_id WHERE lower(u.email)=? LIMIT 1', loginGuard);
  const disabledResponse = worker.indexOf('if (access?.status === "disabled") return json({ error: "This account is currently disabled. Contact support." }, 403', loginGuard);

  assert.ok(loginGuard >= 0, 'password sign-in must have an explicit Worker guard');
  assert.ok(disabledLookup > loginGuard && disabledLookup < authHandler, 'account access status must be checked before Better Auth authenticates the password');
  assert.ok(disabledResponse > disabledLookup && disabledResponse < authHandler, 'disabled accounts must receive a denial before authentication');
});

test('disabled accounts with existing sessions are blocked from protected account APIs', () => {
  const sessionGuard = worker.indexOf('const current = await auth.api.getSession({ headers: request.headers })');
  const disabledLookup = worker.indexOf('SELECT status FROM account_access_controls WHERE account_id=? LIMIT 1', sessionGuard);
  const disabledResponse = worker.indexOf('if (access?.status === "disabled") return json({ error: "This account is currently disabled. Contact support." }, 403', sessionGuard);
  const authHandler = worker.indexOf('const response = await auth.handler(request)', sessionGuard);

  assert.ok(sessionGuard >= 0, 'non-login authenticated requests must resolve the current session');
  assert.ok(disabledLookup > sessionGuard && disabledLookup < authHandler, 'the current account status must be checked before protected auth handlers run');
  assert.ok(disabledResponse > disabledLookup && disabledResponse < authHandler, 'disabled sessions must be denied before protected auth handlers run');
});
