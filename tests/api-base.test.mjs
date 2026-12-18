import test from 'node:test';
import assert from 'node:assert/strict';
import { PRODUCTION_API, resolveApiBase } from '../src/apiBaseCore.mjs';

test('exact production hostnames may use the production API fallback', () => {
  assert.equal(resolveApiBase('router-guard.pages.dev'), PRODUCTION_API);
  assert.equal(resolveApiBase('router-guard-admin.pages.dev'), PRODUCTION_API);
});

test('preview hosts fail closed without an explicit API target', () => {
  assert.equal(resolveApiBase('feature-branch.router-guard.pages.dev'), '');
  assert.equal(resolveApiBase('localhost'), '');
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
  assert.equal(resolveApiBase('ROUTER-GUARD.PAGES.DEV'), PRODUCTION_API);
  assert.equal(resolveApiBase('router-guard.pages.dev.attacker.example'), '');
});
