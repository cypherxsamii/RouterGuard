import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PRODUCTION_API, resolveApiBase } from '../src/apiBaseCore.mjs';
import { onRequest } from '../functions/_middleware.js';

const USER_ORIGIN = 'https://router-guard.pages.dev';
const ADMIN_ORIGIN = 'https://router-guard-admin.pages.dev';

test('production portals use their own origin for the API proxy', () => {
  assert.equal(resolveApiBase('router-guard.pages.dev', '', USER_ORIGIN), USER_ORIGIN);
  assert.equal(resolveApiBase('router-guard-admin.pages.dev', '', ADMIN_ORIGIN), ADMIN_ORIGIN);
  assert.equal(resolveApiBase('router-guard.pages.dev', PRODUCTION_API, USER_ORIGIN), USER_ORIGIN);
});

test('preview hosts fail closed without an explicit API target', () => {
  assert.equal(resolveApiBase('feature-branch.router-guard.pages.dev', '', 'https://feature-branch.router-guard.pages.dev'), '');
  assert.equal(resolveApiBase('localhost', '', 'http://localhost:5173'), '');
});

test('production API URL is rejected on non-production hosts', () => {
  assert.equal(resolveApiBase('feature-branch.router-guard.pages.dev', PRODUCTION_API), '');
  assert.equal(resolveApiBase('localhost', PRODUCTION_API + '/'), '');
  assert.equal(resolveApiBase('preview.example.test', 'https://ROUTERGUARD.NOREPLYLUMICHATAI.WORKERS.DEV/api'), '');
});

test('dedicated non-production API URLs are allowed on preview hosts', () => {
  assert.equal(resolveApiBase('feature-branch.router-guard.pages.dev', 'https://staging-api.example.test/'), 'https://staging-api.example.test');
});

test('production host matching is case-insensitive and exact', () => {
  assert.equal(resolveApiBase('ROUTER-GUARD.PAGES.DEV', '', USER_ORIGIN), USER_ORIGIN);
  assert.equal(resolveApiBase('router-guard.pages.dev.attacker.example', '', 'https://attacker.example'), '');
});

test('user portal exposes welcome, sign-in, signup, demo and workspace paths', () => {
  const source = readFileSync(new URL('../src/PortalEntry.tsx', import.meta.url), 'utf8');
  assert.ok(source.includes("window.history.pushState({},'',normalized)"));
  assert.ok(source.includes("path==='/signin'"));
  assert.ok(source.includes("path==='/signup'"));
  assert.ok(source.includes("path==='/demo'"));
  assert.ok(source.includes("onAuthenticated={()=>navigate('/')}"));
  assert.ok(source.includes('Page not found'));
  assert.doesNotMatch(source, /lockPreviousSession|sessionLockReady|sessionLockFailed|\/api\/auth\/sign-out/);
});
test('admin portal starts locked and requires explicit fresh sign-in', () => {
  const source = readFileSync(new URL('../src/AdminPortal.tsx', import.meta.url), 'utf8');
  assert.match(source, /useState<Phase>\('login'\)/);
  assert.doesNotMatch(source, /useEffect\(\(\)=>\{void checkAdmin\(\);\},\[\]\)/);
});

test('Pages middleware serves only declared user and admin routes', async () => {
  const call = async (url) => onRequest({ request: new Request(url), next: async () => new Response('next') });
  assert.equal((await call('https://router-guard.pages.dev/')).status, 200);
  assert.equal((await call('https://router-guard.pages.dev/signin')).status, 200);
  assert.equal((await call('https://router-guard.pages.dev/signup')).status, 200);
  assert.equal((await call('https://router-guard.pages.dev/demo')).status, 200);
  assert.equal((await call('https://router-guard.pages.dev/admin')).status, 404);
  assert.equal((await call('https://router-guard.pages.dev/not-a-real-page')).status, 404);
  assert.equal((await call('https://router-guard-admin.pages.dev/')).status, 200);
  assert.equal((await call('https://router-guard-admin.pages.dev/admin')).status, 404);
  assert.equal((await call('https://router-guard.pages.dev/api/auth/get-session')).status, 200);
});


test('loading the portal never signs out an existing authenticated session', () => {
  const source = readFileSync(new URL('../src/PortalEntry.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /lockPreviousSession|sessionLockReady|sessionLockFailed/);
  assert.doesNotMatch(source, /fetch\(API_BASE\s*\+\s*['"]\/api\/auth\/sign-out/);
  assert.match(source, /fetch\(API_BASE\s*\+\s*['"]\/api\/auth\/get-session/);
  assert.ok(source.includes("onAuthenticated={()=>navigate('/')}"), 'successful sign-in should return to the welcome page without discarding the session');
});
