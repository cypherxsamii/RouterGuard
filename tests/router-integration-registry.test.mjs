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
    ['calix','Calix'],['adtran','Adtran'],
    ['google-nest','Google Nest Wifi'],['eero','eero'],['belkin','Belkin'],['buffalo','Buffalo'],
    ['fortinet','Fortinet'],['sophos','Sophos'],['sonicwall','SonicWall'],['palo-alto','Palo Alto Networks'],
    ['netgate-pfsense','Netgate / pfSense'],['firewalla','Firewalla'],['ruckus','Ruckus'],['cambium','Cambium Networks'],
    ['extreme-networks','Extreme Networks'],['comtrend','Comtrend'],['mitrastar','MitraStar'],['vantiva','Vantiva'],
    ['engenius','EnGenius'],['peplink','Peplink'],['watchguard','WatchGuard'],['huawei-family','Huawei']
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


test('every wildcard vendor integration stays metadata-only with no management channel',()=>{
  const helper=registry.slice(registry.indexOf('function unverifiedVendorIntegration'),registry.indexOf('export const ROUTER_INTEGRATIONS'));
  assert.ok(helper.includes('verificationStatus: "not_verified"'));
  assert.ok(helper.includes('managementChannels: []'));
  assert.ok(helper.includes('state: "unknown"'));
  assert.ok(helper.includes('automaticDetection: "not_implemented"'));
  assert.doesNotMatch(helper,/state:\\s*"available"|protocol:\\s*"cwmp_tr069"|protocol:\\s*"usp_tr369"|protocol:\\s*"vendor_api"/);
});

test('frontend registry keeps every non-generic family unverified until confidence is verified',()=>{
  const start=adapter.indexOf('const vendorAdapters:Adapter[]');
  const end=adapter.indexOf('const generic:Adapter');
  const vendorSource=adapter.slice(start,end);
  assert.ok(vendorSource.length>0);
  assert.doesNotMatch(vendorSource,/state:\\s*'available'/);
  assert.ok(adapter.includes("if(r.confidence==='verified')return capabilities;"));
  assert.ok(adapter.includes("state:'unknown'"));
});
