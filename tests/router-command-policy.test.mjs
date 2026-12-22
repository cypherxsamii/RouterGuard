import test from 'node:test';
import assert from 'node:assert/strict';
import { authorizeRouterCommand } from '../worker/src/router-command-policy.mjs';
const base = {
  routerProfileId: 'router_12345678',
  gateway: '192.168.1.1',
  integrationId: 'huawei-hg8546m',
  action: 'read_clients'
};
const verified = { plan: 'basic', adapterVerified: true, capabilityVerified: true, routerIdentityVerified: true, routerSideAuthorizationVerified: true };
test('allows a verified read-only operation when trusted server evidence permits it', () => {
  assert.equal(authorizeRouterCommand(base, verified).allowed, true);
});
test('profile attestation alone cannot verify physical router identity or authorize a command', () => {
  const evidence = { plan: 'basic', adapterVerified: true, capabilityVerified: true, profileAttestationValid: true };
  assert.equal(authorizeRouterCommand(base, evidence).code, 'router_identity_unverified');
});
test('verified identity still requires separate router-side authorization', () => {
  const evidence = { plan: 'basic', adapterVerified: true, capabilityVerified: true, routerIdentityVerified: true, routerSideAuthorizationVerified: false };
  assert.equal(authorizeRouterCommand(base, evidence).code, 'router_side_authorization_required');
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
  const evidence = { plan: 'advanced', adapterVerified: true, capabilityVerified: true };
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
