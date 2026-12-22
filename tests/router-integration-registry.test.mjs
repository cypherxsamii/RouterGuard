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
  assert.ok(adapter.includes("matches:r=>hasBrand(r.manufacturer,'Huawei')&&hasBrand(r.model,'HG8546M')"));
  assert.ok(!adapter.includes('(hg|ont|gpon)'));
});


test('network context exposes transient public network metadata without persistence',()=>{
  assert.ok(worker.includes('url.pathname === "/api/network/context"'));
  for (const field of ['publicIp','asn','asOrganization','city','region','country']) assert.ok(worker.includes(field));
  assert.ok(worker.includes('This response is not written to D1 or an activity log.'));
});

test('frontend requests network context automatically without sending account credentials',()=>{
  assert.ok(read('../src/App.tsx').includes("fetch(API_BASE+'/api/network/context',{method:'GET',credentials:'omit',cache:'no-store'})"));
  assert.ok(read('../src/App.tsx').includes('no password guessing or fabricated router details'));
});


test('unverified router identity cannot unlock adapter-specific capability states',()=>{
  const source=read('../src/adapters/registry.ts');
  assert.ok(source.includes("if(r.confidence==='verified')return capabilities;"));
  assert.ok(source.includes("state:'unknown'"));
  assert.ok(source.includes('Router identity is not verified.'));
});


test('backend registry recognizes vendor families without asserting model or firmware support',()=>{
  const vendors=[
    ['openwrt','OpenWrt'],['mikrotik-routeros','MikroTik'],['opnsense','OPNsense'],
    ['tp-link','TP-Link'],['zte','ZTE'],['asus','ASUS'],['netgear','NETGEAR'],
    ['d-link','D-Link'],['tenda','Tenda'],['mercusys','Mercusys'],
    ['nokia','Nokia'],['fiberhome','FiberHome'],['zyxel','Zyxel'],['linksys','Linksys'],
    ['xiaomi','Xiaomi'],['ubiquiti','Ubiquiti'],['cisco','Cisco'],['aruba','Aruba'],
    ['juniper','Juniper'],['draytek','DrayTek'],['ruijie','Ruijie'],['cudy','Cudy'],
    ['gl-inet','GL.iNet'],['keenetic','Keenetic'],['avm-fritz','AVM'],['arris','ARRIS'],
    ['technicolor','Technicolor'],['sagemcom','Sagemcom'],['sercomm','Sercomm'],
    ['arcadyan','Arcadyan'],['totolink','TOTOLINK'],['synology','Synology'],
    ['calix','Calix'],['adtran','Adtran']
  ];
  for(const [id,manufacturer] of vendors){
    assert.ok(registry.includes('["'+id+'", "'+manufacturer+'"]'),manufacturer);
  }
  assert.ok(registry.includes('models: ["*"]'));
  assert.ok(registry.includes('verificationStatus: "not_verified"'));
  assert.ok(registry.includes('managementChannels: []'));
  assert.ok(registry.includes('automaticDetection: "not_implemented"'));
});

test('frontend can request a metadata preflight for every recognized adapter family',()=>{
  assert.ok(read('../src/RouterConnectionAssistant.tsx').includes("return id==='generic'?'':id;"));
  assert.ok(read('../src/RouterConnectionAssistant.tsx').includes("integrationId,manufacturer:router.manufacturer,model:router.model"));
});

test('wildcard model entries are metadata-only and never add CWMP enrollment channels',()=>{
  assert.ok(worker.includes('value === "*" || value.toLowerCase() === model.toLowerCase()'));
  assert.ok(worker.includes('const channel = integration?.managementChannels?.find'));
  assert.ok(worker.includes('if (!integration || !channel'));
});


test('profile attestation explicitly proves account-profile binding only, never router identity or ownership',()=>{
  assert.ok(worker.includes('attestationScope: "account_profile_binding"'));
  assert.ok(worker.includes('routerIdentity: "not_verified"'));
  assert.ok(worker.includes('routerOwnership: "not_verified"'));
  assert.ok(worker.includes('routerControl: "not_authorized"'));
  assert.ok(worker.includes('issueRouterProfileAttestation'));
});

test('frontend does not describe account-profile attestation as proof of router ownership',()=>{
  const assistant=read('../src/RouterConnectionAssistant.tsx');
  assert.ok(assistant.includes('signed account-to-profile binding'));
  assert.ok(assistant.includes('This is not a live router connection'));
  assert.ok(assistant.includes('router-side authorization'));
  assert.ok(!assistant.includes('signed profile ownership check'));
});


test('command authorization requires independent router identity and router-side authorization evidence',()=>{
  const policy=read('../worker/src/router-command-policy.mjs');
  assert.ok(policy.includes('trustedEvidence.routerIdentityVerified !== true'));
  assert.ok(policy.includes('trustedEvidence.routerSideAuthorizationVerified !== true'));
  assert.ok(policy.includes('router_identity_unverified'));
  assert.ok(policy.includes('router_side_authorization_required'));
  assert.ok(worker.includes('routerIdentityVerified: false'));
  assert.ok(worker.includes('routerSideAuthorizationVerified: false'));
  assert.ok(worker.includes('Account-profile attestation is not router identity or router-side consent.'));
});
