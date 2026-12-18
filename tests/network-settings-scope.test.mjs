import test from 'node:test';
import assert from 'node:assert/strict';
import { networkSettingsStorageKey } from '../src/networkSettingsScope.mjs';
const fingerprint = 'a'.repeat(64);
test('settings keys are isolated by router profile even on the same public network', () => {
  assert.notEqual(networkSettingsStorageKey('router-a', fingerprint), networkSettingsStorageKey('router-b', fingerprint));
});
test('same router profile and network resolve to the same settings key', () => {
  assert.equal(networkSettingsStorageKey('router-a', fingerprint), networkSettingsStorageKey('router-a', fingerprint));
});
test('profile IDs are safely encoded and invalid inputs are rejected', () => {
  assert.match(networkSettingsStorageKey('router / one', fingerprint), /^routerguard-defaults-v2:router%20%2F%20one:/);
  assert.equal(networkSettingsStorageKey('', fingerprint), null);
  assert.equal(networkSettingsStorageKey('router-a', 'not-a-hash'), null);
});
