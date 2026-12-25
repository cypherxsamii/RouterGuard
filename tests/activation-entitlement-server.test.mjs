import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const worker = await readFile(new URL('../worker/src/index.ts', import.meta.url), 'utf8');

const entitlementStart = worker.indexOf('if (url.pathname === "/api/account/entitlement" && request.method === "GET")');
const entitlementRoute = worker.slice(entitlementStart, worker.indexOf('\n      }', entitlementStart) + 8);
const deactivationStart = worker.indexOf('if (url.pathname === "/api/activation-keys/deactivate"');
const deactivationRoute = worker.slice(deactivationStart, worker.indexOf('if (url.pathname === "/api/account/entitlement"', deactivationStart));
const revokeStart = worker.indexOf('const revokeMatch = url.pathname.match');
const revokeRoute = worker.slice(revokeStart, worker.indexOf('const reopenMatch = url.pathname.match', revokeStart));
const reconciliationStart = worker.indexOf('async function retireCwmpEnrollmentsOverEntitlement');
const reconciliation = worker.slice(reconciliationStart, worker.indexOf('\n}\n\nasync function recordAdminAudit', reconciliationStart));

test('server entitlement excludes deactivated, revoked, and expired activation keys', () => {
  assert.ok(entitlementStart >= 0, 'account entitlement GET route exists');
  assert.match(entitlementRoute, /a\.deactivated_at IS NULL/);
  assert.match(entitlementRoute, /k\.status='active'/);
  assert.match(entitlementRoute, /k\.expires_at>\?/);
  assert.match(entitlementRoute, /\.bind\(session\.user\.id,now\)/);
  assert.match(entitlementRoute, /entitlement\?\.plan \?\? "basic"/);
  assert.match(entitlementRoute, /entitlement\?\.maxRouters \?\? 1/);
});

test('server chooses the highest currently valid plan, then the latest expiry', () => {
  assert.match(entitlementRoute, /ORDER BY CASE k\.plan WHEN 'pro' THEN 2 WHEN 'advanced' THEN 1 ELSE 0 END DESC, k\.expires_at DESC LIMIT 1/);
  assert.match(entitlementRoute, /maxRouters: entitlement\?\.maxRouters \?\? 1/);
});

test('successful user deactivation immediately reconciles router entitlement', () => {
  assert.match(deactivationRoute, /UPDATE activation_key_activations SET deactivated_at=\?/);
  assert.match(deactivationRoute, /if \(!changed\.meta\.changes\)/);
  assert.match(deactivationRoute, /await retireCwmpEnrollmentsOverEntitlement\(env, now, session\.user\.id\)/);
});

test('admin key revocation reconciles every affected account after the key is revoked', () => {
  assert.match(revokeRoute, /UPDATE activation_keys SET status='revoked'/);
  assert.match(revokeRoute, /SELECT DISTINCT u\.id AS accountId,u\.email FROM activation_key_activations/);
  assert.match(revokeRoute, /retireCwmpEnrollmentsOverEntitlement\(env, now, row\.accountId\)/);
});

test('router enrollment quota reconciliation defaults to one router without a valid entitlement', () => {
  assert.match(reconciliation, /COALESCE\(\(SELECT k\.max_routers/);
  assert.match(reconciliation, /a\.deactivated_at IS NULL/);
  assert.match(reconciliation, /k\.status='active'/);
  assert.match(reconciliation, /k\.expires_at>\?/);
  assert.match(reconciliation, /\),1\) AS max_routers/);
  assert.match(reconciliation, /enrollment_rank>max_routers/);
});

test('scheduled maintenance reconciles expired and revoked plans even without another user request', () => {
  const scheduled = worker.slice(worker.indexOf('async scheduled('), worker.indexOf('async fetch('));
  assert.match(scheduled, /await retireCwmpEnrollmentsOverEntitlement\(env, nowIso\)/);
  assert.match(scheduled, /k\.status='active'/);
  assert.match(scheduled, /k\.expires_at<=\?/);
});
