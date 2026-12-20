import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=(path)=>readFileSync(new URL(path,import.meta.url),'utf8');
const registry=read('../worker/src/router-integrations.ts');
const worker=read('../worker/src/index.ts');
const adapter=read('../src/adapters/registry.ts');

test('Huawei HG8546M registry is explicit and remains unverified until tested',()=>{
  assert.match(registry,/id: "huawei-hg8546m"/);
  assert.match(registry,/models: \\["HG8546M"\\]/);
  assert.match(registry,/verificationStatus: "not_verified"/);
  assert.match(registry,/automaticDetection: "not_implemented"/);
  assert.match(registry,/protocol: "not_confirmed"/);
  assert.match(registry,/hardwareRevisionsReported: \\["180F.A"\\]/);
  assert.match(registry,/ownerReportedVersions: \\["V5R020C00S255"\\]/);
  assert.match(registry,/testedVersions: \\[]/);
});

test('registry defines minimum plan tiers without claiming hardware support',()=>{
  assert.match(registry,/minimumPlan: "basic"/);
  assert.match(registry,/minimumPlan: "advanced"/);
  assert.match(registry,/minimumPlan: "pro"/);
  assert.match(registry,/state: "unknown"/);
  assert.match(registry,/state: "requires_setup"/);
  assert.match(registry,/state: "unsupported"/);
});

test('Worker exposes only a read-only registry metadata endpoint',()=>{
  assert.match(worker,/url\\.pathname === "\\/api\\/router-integrations"/);
  assert.match(worker,/ROUTER_INTEGRATIONS/);
  assert.match(worker,/request\\.method !== "GET"/);
  // Match actual object keys, not explanatory prose such as "no router cookies".
  assert.doesNotMatch(registry,/(?:^|[,{]\\s*)(?:password|cookies?|authorizationToken|privateIp)\\s*:/im);
});

test('frontend Huawei placeholder is scoped to the exact HG8546M model',()=>{
  assert.match(adapter,/matches:r=>\\/huawei\\/i.test\\(r.manufacturer\\)&&\\/hg8546m\\/i.test\\(r.model\\)/);
  assert.doesNotMatch(adapter,/manufacturer\\).*\\(hg\\|ont\\|gpon\\)/);
});
