import test from 'node:test';
import assert from 'node:assert/strict';
import { authorizeRouterCommand } from '../worker/src/router-command-policy.mjs';
const base = {
  routerProfileId: 'router_12345678',
  gateway: '192.168.1.1',
  integrationId: 'huawei-hg8546m',
  action: 'read_clients'
};
const verified = { plan: 'basic', integrationId: 'huawei-hg8546m', adapterVerified: true, capabilityVerified: true, routerIdentityVerified: true, routerSideAuthorizationVerified: true };
test('allows a verified read-only operation when trusted server evidence permits it', () => {
  assert.equal(authorizeRouterCommand(base, verified).allowed, true);
});
test('does not trust client-supplied plan or adapter verification fields', () => {
  const result = authorizeRouterCommand({ ...base, plan: 'pro', adapterVerified: true, capabilityVerified: true }, { plan: 'basic', adapterVerified: false, capabilityVerified: false });
  assert.equal(result.code, 'unexpected_field');
});
test('rejects public, loopback and link-local targets', () => {
  for (const gateway of ['8.8.8.8', '127.0.0.1', '169.254.1.1', '192.0.2.1']) {
    assert.equal(authorizeRouterCommand({ ...base, gateway }, verified).allowed, false, gateway);
  }
});
test('write operations require owner confirmation and a server-recorded recovery path', () => {
  const request = { ...base, action: 'block_device', ownerConfirmed: true };
  const evidence = { plan: 'advanced', integrationId: 'huawei-hg8546m', adapterVerified: true, capabilityVerified: true, routerIdentityVerified: true, routerSideAuthorizationVerified: true };
  assert.equal(authorizeRouterCommand({ ...request, ownerConfirmed: false }, evidence).code, 'owner_confirmation_required');
  assert.equal(authorizeRouterCommand(request, evidence).code, 'recovery_required');
  assert.equal(authorizeRouterCommand(request, { ...evidence, recoveryPrepared: true }).allowed, true);
});
test('rejects credentials, cookies, tokens and all unrecognized fields', () => {
  const result = authorizeRouterCommand({ ...base, password: 'do-not-send' }, verified);
  assert.equal(result.code, 'unexpected_field');
});
test('enforces plan requirements using server-trusted entitlement evidence', () => {
  assert.equal(authorizeRouterCommand({ ...base, action: 'read_counters' }, verified).code, 'plan_required');
});

test('accepts RFC1918 IPv4 and private ULA IPv6 command gateways', () => {
  for (const gateway of ['10.0.0.1', '192.168.1.1', '172.16.0.1', 'fc00::1', 'fd00::1', 'fd12:3456:789a::1']) {
    assert.equal(authorizeRouterCommand({ ...base, gateway }, verified).allowed, true, gateway);
  }
  for (const gateway of ['::1', 'fe80::1', '2001:4860:4860::8888', 'fd00::1%eth0', '::ffff:192.168.1.1']) {
    assert.equal(authorizeRouterCommand({ ...base, gateway }, verified).code, 'invalid_gateway', gateway);
  }
});
