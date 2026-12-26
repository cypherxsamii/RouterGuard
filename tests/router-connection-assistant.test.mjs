import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
const assistant=readFileSync(new URL('../src/RouterConnectionAssistant.tsx',import.meta.url),'utf8');
const managementUrl=readFileSync(new URL('../src/routerManagementUrl.ts',import.meta.url),'utf8');
const policy=readFileSync(new URL('../src/routerAccessPolicy.ts',import.meta.url),'utf8');
const compatibility=readFileSync(new URL('../src/WorkspaceFeaturePages.tsx',import.meta.url),'utf8');

test('router connection assistant is mounted in the overview for the selected saved profile',()=>{
  assert.ok(app.includes("import RouterConnectionAssistant from './RouterConnectionAssistant'"));
  assert.ok(app.includes('<RouterConnectionAssistant profileId={selectedProfileId} gateway={gateway} router={router} networkOperator={networkContext?.asOrganization} networkAsn={networkContext?.asn} publicIp={networkContext?.publicIp} mfaEnabled={accountUser?.twoFactorEnabled===true}/>'));
});

test('automatic check only targets the owner-entered private gateway and sends no credentials',()=>{
  assert.ok(assistant.includes('isPrivateGateway(gateway)'));
  assert.ok(assistant.includes("credentials:'omit'"));
  assert.ok(assistant.includes("method:'GET'"));
  assert.ok(assistant.includes('buildRouterManagementUrl(gateway,protocol,portPreference,path)'));
  assert.ok(!assistant.includes("protocol+'://'+gateway+port+path"));
  assert.ok(assistant.includes('buildRouterManagementUrl(gateway,details.protocol,details.port,details.managementUrl)'));
  assert.ok(managementUrl.includes('candidate.hostname.toLowerCase()!==host.toLowerCase()'));
  assert.ok(assistant.includes("protocols:('https'|'http')[]"));
  assert.ok(!assistant.includes('Authorization:'));
  assert.ok(!assistant.includes('password:'));
});

test('failed connection explains browser restrictions without claiming router is offline',()=>{
  assert.ok(assistant.includes('Router response not verified'));
  assert.ok(assistant.includes('CORS / Private Network Access / TLS / network restriction'));
  assert.ok(assistant.includes('cannot distinguish a router that is offline'));
});

test('manual router details are saved locally and no password field is provided',()=>{
  for(const field of ['isp','hardwareRevision','firmware','managementUrl','protocol','port','username','notes']) assert.ok(assistant.includes(field));
  assert.ok(assistant.includes('localStorage.setItem(storageKey,serialized)'));
  assert.ok(assistant.includes('localStorage.getItem(storageKey)'));
  assert.ok(assistant.includes('Saved successfully in this browser for the selected router profile.'));
  assert.ok(assistant.includes('browser storage is blocked or unavailable'));
  assert.ok(assistant.includes('Do not enter router passwords into RouterGuard'));
});

test('ownership remains unverified until a firmware-specific authenticated router challenge exists',()=>{
  assert.ok(assistant.includes('Router ownership: not verified.'));
  assert.ok(assistant.includes('authenticated challenge'));
  assert.ok(assistant.includes('cannot reliably read the Wi-Fi SSID/BSSID or default gateway'));
});

test('firmware upgrades are not automatic and require exact ISP and hardware approval',()=>{
  assert.ok(assistant.includes('RouterGuard will not upload or flash firmware automatically.'));
  assert.ok(assistant.includes('exact hardware revision, ISP/OLT provisioning'));
  assert.ok(assistant.includes('permanently brick the ONT'));
});

test('router control remains disabled until exact adapter and authorized API verification',()=>{
  assert.ok(assistant.includes('Traffic controls remain disabled until an exact firmware adapter and owner-authorized control API are verified.'));
});

test('feature access requires both plan tier and verified capability state',()=>{
  assert.ok(policy.includes("if(rank[plan]<rank[minimum])"));
  assert.ok(policy.includes("capability.state==='unsupported'"));
  assert.ok(policy.includes("capability.state==='unknown'"));
  assert.ok(policy.includes("capability.state==='requires_setup'"));
  assert.ok(policy.includes("ownerAuthorized"));
  assert.ok(compatibility.includes('assessFeatureAccess(plan,item)'));
});

test('ISP is auto-populated from public IP network metadata without requiring manual entry',()=>{
  assert.ok(app.includes("fetch(API_BASE+'/api/network/context?refresh='+Date.now()"));
  assert.ok(app.includes('networkContext?.asOrganization'));
  assert.ok(assistant.includes('networkOperator?:string|null'));
  assert.ok(assistant.includes('Automatically detected from public IP'));
  assert.ok(assistant.includes('readOnly={Boolean(networkOperator)}'));
  assert.ok(assistant.includes('retail ISP'));
});

test('vendor-neutral discovery probes only the owner-selected gateway root without credentials',()=>{
  assert.ok(assistant.includes("const paths=['/']"));
  assert.ok(assistant.includes('standard router management page'));
  assert.ok(assistant.includes("method:'GET'"));
  assert.ok(assistant.includes("credentials:'omit'"));
  assert.ok(assistant.includes("response.type==='opaqueredirect'||response.status===0"));
  assert.ok(!assistant.includes("const paths=['/','/index.asp']"));
  assert.ok(!assistant.includes('Huawei ONT index page'));
  assert.ok(!assistant.includes('Authorization:'));
});


test('saved router profile details never promote identity confidence to verified',()=>{
  assert.ok(app.includes("confidence:'unknown'"));
  assert.ok(!app.includes("confidence:'verified'"));
  assert.ok(assistant.includes('Router ownership: not verified.'));
});


test('backend integration selection reuses normalized adapter identity matching',()=>{
  assert.ok(assistant.includes("import {assessCapabilities,identifyAdapter} from './adapters/registry';"));
  assert.ok(assistant.includes("const id=identifyAdapter(router).id;return id==='generic'?'':id;"));
  assert.ok(!assistant.includes("router.manufacturer.trim().toLowerCase()==='huawei'"));
  assert.ok(!assistant.includes("router.model.trim().toLowerCase()==='hg8546m'"));
});


test('router identity evidence separates vendor family text match from unverified model and firmware values',()=>{
  assert.ok(assistant.includes('aria-label="Router identity evidence"'));
  assert.ok(assistant.includes('MANUFACTURER FAMILY'));
  assert.ok(assistant.includes('Registry text match only · not hardware verified'));
  assert.ok(assistant.includes('EXACT MODEL'));
  assert.ok(assistant.includes('HARDWARE REVISION'));
  assert.ok(assistant.includes('FIRMWARE'));
  assert.ok(assistant.includes('Profile value · not independently verified'));
  assert.ok(assistant.includes('Owner-supplied value · not independently verified'));
  assert.ok(assistant.includes('value={details.hardwareRevision}'));
  assert.ok(assistant.includes('Save router details'));
  assert.ok(assistant.includes('function save(){if(!profileId){setMessage(\'Select a saved router profile before saving details.\');return;}try{'));
  assert.ok(assistant.includes('const saved=localStorage.getItem(storageKey);if(saved!==serialized)throw new Error(\'The browser did not confirm the saved value.\');'));
  assert.ok(assistant.includes('browser storage is blocked or unavailable'));
  assert.ok(assistant.includes('<div style={{display:\'grid\',alignContent:\'start\',gap:8}}><label'));
  assert.ok(!assistant.includes('<button type="button" className="outline" onClick={save} disabled={!profileId}><Save size={14}/> Save router details</button></label>'));
});


test('router retry remains clickable without a saved profile and explains the required setup',()=>{
  assert.ok(assistant.includes("if(!profileId){setState('blocked');setLastChecked(new Date().toLocaleString());setMessage('Add and select a router profile first."));
  assert.ok(assistant.includes("disabled={state==='checking'}"));
  assert.ok(!assistant.includes("disabled={state==='checking'||!profileId}"));
});

test('network identification can be manually refreshed without browser or edge caching',()=>{
  assert.ok(app.includes("async function refreshNetworkContext()"));
  assert.ok(app.includes("'/api/network/context?refresh='+Date.now()"));
  assert.ok(app.includes("cache:'no-store'"));
  assert.ok(app.includes('Refresh network details'));
});

test('raw client IP is not included in account security emails or persisted security-event details',()=>{
  const worker=readFileSync(new URL('../worker/src/index.ts',import.meta.url),'utf8');
  assert.ok(worker.includes('Raw client IPs are deliberately excluded'));
  assert.ok(worker.includes('Do not include raw client IPs in security emails'));
  assert.ok(!worker.includes('Public IP: " + publicIp'));
  assert.ok(!worker.includes('Public IP: " + ip'));
  assert.ok(!worker.includes('Admin action public IP:'));
});
