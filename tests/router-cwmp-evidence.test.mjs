import test from 'node:test';
import assert from 'node:assert/strict';
import { assessCwmpEnrollmentEvidence } from '../worker/src/router-cwmp-evidence.mjs';

const now = Date.parse('2026-12-22T17:00:00.000Z');
const valid = {
  status: 'connected', manufacturer: 'Huawei', productClass: 'HG8546M',
  expectedSerialNumber: 'RG-ONT-12345',
  observedManufacturer: 'Huawei Technologies Co., Ltd',
  observedProductClass: 'HG8546M', serialNumber: 'RG-ONT-12345',
  lastInformAt: new Date(now - 30_000).toISOString(),
  deviceInfoUpdatedAt: new Date(now - 20_000).toISOString(),
  expiresAt: new Date(now + 86_400_000).toISOString(),
  deviceInfoJson: JSON.stringify({ manufacturer: 'Huawei Technologies Co., Ltd', model: 'HG8546M', hardwareVersion: '180F.A', softwareVersion: 'V5R020C00S255' })
};

test('reports authenticated fresh CWMP identity evidence without granting router control', () => {
  const result = assessCwmpEnrollmentEvidence(valid, now);
  assert.equal(result.channelStatus, 'authenticated_fresh');
  assert.equal(result.identityEvidence, 'router_reported_identity_authenticated');
  assert.equal(result.deviceInfoComplete, true);
  assert.equal(result.routerOwnership, 'not_verified');
  assert.equal(result.routerControlAuthorized, false);
  assert.deepEqual(result.reasons, []);
});

test('pending, stale, future-dated, and expired enrollments never produce fresh evidence', () => {
  for (const patch of [
    { status: 'pending' }, { lastInformAt: new Date(now - 5 * 60_000 - 1).toISOString() },
    { lastInformAt: new Date(now + 1_000).toISOString() },
    { deviceInfoUpdatedAt: new Date(now - 5 * 60_000 - 1).toISOString() },
    { expiresAt: new Date(now - 1).toISOString() }
  ]) {
    const result = assessCwmpEnrollmentEvidence({ ...valid, ...patch }, now);
    assert.equal(result.channelStatus, 'not_ready');
    assert.equal(result.routerControlAuthorized, false);
  }
});

test('manufacturer, product class and serial mismatches fail closed', () => {
  for (const patch of [
    { observedManufacturer: 'ZTE' }, { observedManufacturer: 'Huawei Networks' },
    { observedManufacturer: 'HuaweiTech' }, { observedProductClass: 'HG8145' },
    { serialNumber: 'OTHER' }
  ]) assert.equal(assessCwmpEnrollmentEvidence({ ...valid, ...patch }, now).channelStatus, 'not_ready');
});

test('known legal manufacturer suffixes normalize without accepting arbitrary prefixes', () => {
  for (const observedManufacturer of ['Huawei Technologies Co., Ltd.', 'HUAWEI TECHNOLOGIES COMPANY LIMITED', 'Huawei Ltd.']) {
    assert.equal(assessCwmpEnrollmentEvidence({ ...valid, observedManufacturer }, now).channelStatus, 'authenticated_fresh');
  }
  assert.equal(assessCwmpEnrollmentEvidence({ ...valid, observedManufacturer: 'Huawei Networks Incorporated' }, now).channelStatus, 'not_ready');
});

test('DeviceInfo manufacturer uses the same strict canonical comparison', () => {
  const legalSuffix = JSON.stringify({ manufacturer: 'HUAWEI TECHNOLOGIES COMPANY LIMITED', model: 'HG8546M', hardwareVersion: '180F.A', softwareVersion: 'V5R020C00S255' });
  assert.equal(assessCwmpEnrollmentEvidence({ ...valid, deviceInfoJson: legalSuffix }, now).channelStatus, 'authenticated_fresh');
  const spoofedPrefix = JSON.stringify({ manufacturer: 'Huawei Networks', model: 'HG8546M', hardwareVersion: '180F.A', softwareVersion: 'V5R020C00S255' });
  const result = assessCwmpEnrollmentEvidence({ ...valid, deviceInfoJson: spoofedPrefix }, now);
  assert.equal(result.channelStatus, 'not_ready');
  assert.ok(result.reasons.some((reason) => reason.includes('DeviceInfo manufacturer')));
});

test('missing or malformed read-only DeviceInfo never counts as complete identity evidence', () => {
  for (const deviceInfoJson of ['{broken', '{}', JSON.stringify({ manufacturer: 'Huawei', model: 'HG8546M' })]) {
    const result = assessCwmpEnrollmentEvidence({ ...valid, deviceInfoJson }, now);
    assert.equal(result.deviceInfoComplete, false);
    assert.equal(result.channelStatus, 'not_ready');
    assert.equal(result.routerControlAuthorized, false);
  }
});

test('DeviceInfo manufacturer must agree with the authenticated Inform identity', () => {
  const deviceInfoJson = JSON.stringify({ manufacturer: 'ZTE', model: 'HG8546M', hardwareVersion: '180F.A', softwareVersion: 'V5R020C00S255' });
  const result = assessCwmpEnrollmentEvidence({ ...valid, deviceInfoJson }, now);
  assert.equal(result.channelStatus, 'not_ready');
  assert.ok(result.reasons.some((reason) => reason.includes('manufacturer')));
});


test('invalid calendar and clock timestamps never authenticate CWMP identity evidence', () => {
  for (const lastInformAt of [
    '2026-02-31T17:00:00.000Z',
    '2026-13-01T17:00:00.000Z',
    '2026-12-27T24:00:00.000Z',
    '2026-12-27T17:60:00.000Z',
    '2026-12-27T17:00:60.000Z',
    '2026-12-27T17:00:00+25:00',
    '2026-12-27T17:00:00+05:99'
  ]) {
    const result = assessCwmpEnrollmentEvidence({ ...valid, lastInformAt }, now);
    assert.equal(result.channelStatus, 'not_ready', lastInformAt);
    assert.equal(result.routerControlAuthorized, false);
  }
});
