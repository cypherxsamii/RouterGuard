import test from 'node:test';
import assert from 'node:assert/strict';
import { assessRouterCapability } from '../worker/src/router-capability-assessment.mjs';

const verified = {
  models: ['HG8546M'],
  verificationStatus: 'verified',
  testedHardwareRevisions: ['REV-A'],
  firmware: { status: 'verified', testedVersions: ['V1.2.3'] },
  features: [{ id: 'connected_devices', state: 'available' }]
};

test('requires exact model, authenticated firmware match, verified adapter and available feature', () => {
  const result = assessRouterCapability(verified, 'HG8546M', 'connected_devices', 'V1.2.3', 'REV-A');
  assert.equal(result.capabilityVerified, true);
  assert.equal(result.hardwareRevisionVerified, true);
  assert.deepEqual(result.reasons, []);
});

test('does not treat manufacturer wildcard as exact model support', () => {
  const result = assessRouterCapability({ ...verified, models: ['*'] }, 'HG8546M', 'connected_devices', 'V1.2.3', 'REV-A');
  assert.equal(result.wildcardOnly, true);
  assert.equal(result.capabilityVerified, false);
  assert.ok(result.reasons.some((reason) => reason.includes('wildcard')));
});

test('does not treat owner-reported or unknown firmware as tested firmware', () => {
  const result = assessRouterCapability(verified, 'HG8546M', 'connected_devices', null, 'REV-A');
  assert.equal(result.firmwareVerified, false);
  assert.equal(result.capabilityVerified, false);
});

test('rejects firmware not in the independently tested list', () => {
  const result = assessRouterCapability(verified, 'HG8546M', 'connected_devices', 'V9.9.9', 'REV-A');
  assert.equal(result.firmwareVerified, false);
  assert.equal(result.capabilityVerified, false);
});

test('rejects unverified adapters and unavailable capabilities', () => {
  const unverified = assessRouterCapability({ ...verified, verificationStatus: 'not_verified' }, 'HG8546M', 'connected_devices', 'V1.2.3', 'REV-A');
  assert.equal(unverified.capabilityVerified, false);
  const unavailable = assessRouterCapability({ ...verified, features: [{ id: 'connected_devices', state: 'unknown' }] }, 'HG8546M', 'connected_devices', 'V1.2.3', 'REV-A');
  assert.equal(unavailable.capabilityVerified, false);
});

test('rejects an authenticated but untested hardware revision', () => {
  const result = assessRouterCapability(verified, 'HG8546M', 'connected_devices', 'V1.2.3', 'REV-B');
  assert.equal(result.hardwareRevisionVerified, false);
  assert.equal(result.capabilityVerified, false);
});

test('fails closed when model or feature data is absent', () => {
  const result = assessRouterCapability({}, null, 'connected_devices', null);
  assert.equal(result.capabilityVerified, false);
  assert.equal(result.exactModel, false);
  assert.equal(result.featureAvailable, false);
});
