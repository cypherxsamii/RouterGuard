import test from 'node:test';
import assert from 'node:assert/strict';
import { ROUTER_INTEGRATIONS } from '../worker/src/router-integrations.ts';

test('owner-reported hardware revisions are never promoted to independently tested revisions', () => {
  const huawei = ROUTER_INTEGRATIONS.find((item) => item.id === 'huawei-hg8546m');
  assert.ok(huawei);
  assert.deepEqual(huawei.hardwareRevisionsReported, ['180F.A']);
  assert.deepEqual(huawei.testedHardwareRevisions, []);
  assert.equal(huawei.verificationStatus, 'not_verified');
  assert.deepEqual(huawei.firmware.testedVersions, []);
});

test('every unverified manufacturer-family wildcard starts with no tested hardware revisions', () => {
  for (const integration of ROUTER_INTEGRATIONS.filter((item) => item.models.includes('*'))) {
    assert.deepEqual(integration.testedHardwareRevisions, [], integration.id);
    assert.equal(integration.verificationStatus, 'not_verified', integration.id);
  }
});
