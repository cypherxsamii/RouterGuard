import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const registrySource = await readFile(new URL('../worker/src/router-integrations.ts', import.meta.url), 'utf8');

test('owner-reported hardware revisions are kept separate from tested revisions', () => {
  const huawei = registrySource.split('id: "huawei-hg8546m"')[1]?.split('...[')[0] ?? '';
  assert.match(huawei, /hardwareRevisionsReported: \["180F\.A"\]/);
  assert.match(huawei, /testedHardwareRevisions: \[\]/);
  assert.match(huawei, /verificationStatus: "not_verified"/);
  assert.match(huawei, /testedVersions: \[\]/);
});

test('every unverified manufacturer-family integration starts with no tested hardware revisions', () => {
  assert.match(registrySource, /function unverifiedVendorIntegration[\s\S]*?testedHardwareRevisions: \[\]/);
  assert.match(registrySource, /verificationStatus: "not_verified"/);
});
