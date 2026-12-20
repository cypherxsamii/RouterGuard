import test from 'node:test';
import assert from 'node:assert/strict';
import { authorizeRouterCommand } from '../worker/src/router-command-policy.mjs';
const base = {
  routerProfileId: 'router_12345678',
  gateway: '192.168.1.1',
  integrationId: 'huawei-hg8546m',
  action: 'read_clients',
  plan: 'basic',
  adapterVerified: true,
  capabilityVerified: true
};
test('allows a verified read-only operation for an eligible plan', () => {
  assert.equal(authorizeRouterCommand(base).allowed, true);
});
test('does not mistake a gateway address for adapter verification', () => {
  const result = authorizeRouterCommand({ ...base, adapterVerified: false });
  assert.equal(result.code, 'capability_unverified');
});
test('rejects public, loopback and link-local targets', () => {
  for (const gateway of ['8.8.8.8', '127.0.0.1', '169.254.1.1', '192.0.2.1']) {
    assert.equal(authorizeRouterCommand({ ...base, gateway }).allowed, false, gateway);
  }
});
test('write operations require owner confirmation and a prepared recovery path', () => {
  const request = { ...base, action: 'block_device', plan: 'advanced' };
  assert.equal(authorizeRouterCommand(request).code, 'owner_confirmation_required');
  assert.equal(authorizeRouterCommand({ ...request, ownerConfirmed: true }).code, 'recovery_required');
  assert.equal(authorizeRouterCommand({ ...request, ownerConfirmed: true, recoveryPrepared: true }).allowed, true);
});
test('rejects credentials, cookies, tokens and all unrecognized fields', () => {
  const result = authorizeRouterCommand({ ...base, password: 'do-not-send' });
  assert.equal(result.code, 'unexpected_field');
});
test('enforces plan requirements', () => {
  assert.equal(authorizeRouterCommand({ ...base, action: 'read_counters' }).code, 'plan_required');
});
