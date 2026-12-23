import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const registry = await readFile(new URL('../worker/src/router-integrations.ts', import.meta.url), 'utf8');

test('Huawei worker registry does not label unimplemented status or DNS paths as setup-ready', () => {
  const huawei = registry.split('id: "huawei-hg8546m"')[1]?.split('...[')[0] ?? '';
  assert.ok(huawei.includes('id: "router_status"'));
  assert.ok(huawei.includes('id: "dns_insights"'));
  assert.equal(huawei.includes('state: "requires_setup"'), false);
  assert.match(huawei, /id: "router_status"[\s\S]*?state: "unknown"/);
  assert.match(huawei, /id: "dns_insights"[\s\S]*?state: "unknown"/);
  assert.match(huawei, /No verified read-only setup path/);
  assert.match(huawei, /No verified DNS log/);
});

test('unverified vendor families expose only unknown capabilities', () => {
  const helper = registry.split('function unverifiedVendorIntegration')[1]?.split('export const ROUTER_INTEGRATIONS')[0] ?? '';
  assert.ok(helper.includes('state: "unknown"'));
  assert.ok(helper.includes('verificationStatus: "not_verified"'));
  assert.ok(helper.includes('automaticDetection: "not_implemented"'));
});
