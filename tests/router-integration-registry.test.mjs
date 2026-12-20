import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=(path)=>readFileSync(new URL(path,import.meta.url),'utf8');
const registry=read('../worker/src/router-integrations.ts');
const worker=read('../worker/src/index.ts');
const adapter=read('../src/adapters/registry.ts');

test('Huawei HG8546M registry is explicit and remains unverified until tested',()=>{
  for (const value of [
    'id: "huawei-hg8546m"',
    'models: ["HG8546M"]',
    'verificationStatus: "not_verified"',
    'automaticDetection: "not_implemented"',
    'protocol: "not_confirmed"',
    'hardwareRevisionsReported: ["180F.A"]',
    'ownerReportedVersions: ["V5R020C00S255"]',
    'testedVersions: []'
  ]) assert.ok(registry.includes(value), value);
});

test('registry defines minimum plan tiers without claiming hardware support',()=>{
  for (const value of [
    'minimumPlan: "basic"',
    'minimumPlan: "advanced"',
    'minimumPlan: "pro"',
    'state: "unknown"',
    'state: "requires_setup"',
    'state: "unsupported"'
  ]) assert.ok(registry.includes(value), value);
});

test('Worker exposes only a read-only registry metadata endpoint',()=>{
  assert.ok(worker.includes('url.pathname === "/api/router-integrations"'));
  assert.ok(worker.includes('ROUTER_INTEGRATIONS'));
  assert.ok(worker.includes('request.method !== "GET"'));
  // Check for actual sensitive object keys, not explanatory prose mentioning cookies.
  assert.doesNotMatch(registry,/(?:^|[,{]\\s*)(?:password|cookies?|authorizationToken|privateIp)\\s*:/im);
});

test('frontend Huawei placeholder is scoped to the exact HG8546M model',()=>{
  assert.ok(adapter.includes('matches:r=>/huawei/i.test(r.manufacturer)&&/hg8546m/i.test(r.model)'));
  assert.ok(!adapter.includes('(hg|ont|gpon)'));
});
