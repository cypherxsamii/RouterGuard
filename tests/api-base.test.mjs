import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PRODUCTION_API, resolveApiBase } from '../src/apiBaseCore.mjs';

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

test('user portal uses explicit sign-in, signup, demo and workspace paths', () => {
  const source = readFileSync(new URL('../src/PortalEntry.tsx', import.meta.url), 'utf8');
  assert.match(source, /window\\.history\\.pushState\\(\\{\\},'',normalized\\)/);
  assert.match(source, /path==='\\/signin'/);
  assert.match(source, /path==='\\/signup'/);
  assert.match(source, /path==='\\/demo'/);
  assert.match(source, /Page not found/);
  assert.match(source, /sessionLockFailed/);
});
test('admin portal starts locked and requires explicit fresh sign-in', () => {
  const source = readFileSync(new URL('../src/AdminPortal.tsx', import.meta.url), 'utf8');
  assert.match(source, /useState<Phase>\('login'\)/);
  assert.doesNotMatch(source, /useEffect\(\(\)=>\{void checkAdmin\(\);\},\[\]\)/);
});
