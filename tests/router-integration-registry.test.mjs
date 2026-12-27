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
    'type IntegrationState = "available" | "unknown" | "requires_setup" | "unsupported";',
    'state: "unsupported"'
  ]) assert.ok(registry.includes(value), value);
});

test('Worker exposes only a read-only registry metadata endpoint',()=>{
  assert.ok(worker.includes('url.pathname === "/api/router-integrations"'));
  assert.ok(worker.includes('ROUTER_INTEGRATIONS'));
  assert.ok(worker.includes('request.method !== "GET"'));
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
  assert.ok(read('../src/App.tsx').includes("fetch(API_BASE+'/api/network/context?refresh='+Date.now(),{method:'GET',credentials:'omit',cache:'no-store',headers:{'cache-control':'no-cache','pragma':'no-cache'}})"));
  assert.ok(read('../src/App.tsx').includes('no password guessing or fabricated router details'));
});

test('unverified router identity cannot unlock adapter-specific capability states',()=>{
  const source=read('../src/adapters/registry.ts');
  assert.ok(source.includes("if(valid&&identity.confidence==='verified')return capabilities;"));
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

test('basic traffic counters use the Basic tier consistently across backend and dashboard registries',()=>{
  assert.ok(registry.includes('feature("traffic_counters", "Traffic counters", "basic")'));
  assert.ok(registry.includes('id: "traffic_counters",\n        label: "Traffic counters",\n        minimumPlan: "basic"'));
  assert.ok(adapter.includes("id:'counters',label:'Traffic counters',level:'basic'"));
});

test('Huawei EchoLife HS8145C5 owner-reported hardware and firmware are registered as unverified',()=>{
  for (const value of [
    'unverifiedReportedModelIntegration("huawei-hs8145c5", "Huawei", "HS8145C5", "180F.A", "V5R019C20S142")',
    'models: [model]',
    'hardwareRevisionsReported: [hardwareRevision]',
    'ownerReportedVersions: [firmwareVersion]',
    'No local management protocol, API, authenticated read-only data source or control operation has been verified'
  ]) assert.ok(registry.includes(value), value);
  assert.ok(adapter.includes("id:'huawei-hs8145c5'"));
  assert.ok(adapter.includes("label:'Huawei EchoLife HS8145C5'"));
  assert.ok(adapter.includes("hasBrand(r.model,'HS8145C5')"));
  assert.ok(adapter.includes('V5R019C20S142'));
});


test('HS8145C5 registry reflects the newer live TR-069 screenshot and unsupported reverse callback boundary',()=>{
  assert.ok(registry.includes('both Connection Request username/password fields marked required'));
  assert.ok(registry.includes('ACS-to-router Connection Request callback is not implemented'));
  assert.ok(registry.includes('credential issuance is paused for this observed model/firmware candidate'));
  assert.ok(registry.includes('A separate saved XML backup had CWMP disabled'));
});
