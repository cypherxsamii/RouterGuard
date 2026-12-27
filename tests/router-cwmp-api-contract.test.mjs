import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseCwmpParameterValuesResponse } from '../worker/src/router-cwmp.mjs';

const worker = await readFile(new URL('../worker/src/index.ts', import.meta.url), 'utf8');
const migration = await readFile(new URL('../worker/migrations/0008_router_cwmp_enrollments.sql', import.meta.url), 'utf8');
const expiryMigration = await readFile(new URL('../worker/migrations/0009_router_cwmp_credential_expiry.sql', import.meta.url), 'utf8');
const dataModelMigration = await readFile(new URL('../worker/migrations/0013_router_cwmp_data_model_fallback.sql', import.meta.url), 'utf8');
const connectedHostsMigration = await readFile(new URL('../worker/migrations/0014_router_cwmp_connected_hosts.sql', import.meta.url), 'utf8');
const trafficMigration = await readFile(new URL('../worker/migrations/0017_router_cwmp_traffic_snapshots.sql', import.meta.url), 'utf8');
const registry = await readFile(new URL('../worker/src/router-integrations.ts', import.meta.url), 'utf8');
const ui = await readFile(new URL('../src/RouterCwmpEnrollment.tsx', import.meta.url), 'utf8');
const onboarding = await readFile(new URL('../docs/CUSTOMER_MANAGED_CWMP_ONBOARDING.md', import.meta.url), 'utf8');
const discovery = await readFile(new URL('../docs/ROUTER_DISCOVERY_AUTHORIZED_ACCESS.md', import.meta.url), 'utf8');

test('CWMP enrollment requires verified account session, MFA and explicit owner authorization', () => {
  const route = worker.split('if (url.pathname === "/api/router/cwmp/enrollments" && request.method === "POST")')[1]?.split('if (url.pathname === "/api/router/cwmp/enrollments/revoke"')[0] ?? '';
  assert.ok(route.includes('auth.api.getSession'));
  assert.ok(route.includes('emailVerified'));
  assert.ok(route.includes('twoFactorEnabled !== true'));
  assert.ok(route.includes('ownerConfirmed !== true'));
  assert.ok(route.includes('account_access_controls'));
  assert.ok(route.includes('serialNumber.length < 1'));
  assert.ok(route.includes('exact router serial number are required'));
});
test('CWMP enrollment enforces ACS editability confirmation on the server before creating credentials', () => {
  const route = worker.split('if (url.pathname === "/api/router/cwmp/enrollments" && request.method === "POST")')[1]?.split('if (url.pathname === "/api/router/cwmp/enrollments/revoke"')[0] ?? '';
  const ownerGate = route.indexOf('body.ownerConfirmed !== true');
  const acsGate = route.indexOf('body.acsEditableConfirmed !== true');
  const credentialGeneration = route.indexOf('generateCwmpSecret()');
  const insert = route.indexOf('INSERT INTO router_cwmp_enrollments');
  assert.ok(ownerGate >= 0 && acsGate > ownerGate);
  assert.ok(credentialGeneration > acsGate && insert > acsGate);
  assert.ok(route.includes('Confirm that the ACS URL field is editable and owner-controlled'));
  assert.ok(ui.includes('acsEditableConfirmed:true'));
  assert.ok(ui.includes('!acsEditableConfirmed'));
});

test('scheduled maintenance retires expired CWMP credentials without deleting enrollment evidence', () => {
  const scheduled = worker.split('async scheduled(')[1]?.split('async fetch(')[0] ?? '';
  const cleanupAt = scheduled.indexOf("UPDATE router_cwmp_enrollments SET status='revoked'");
  const planNotificationsAt = scheduled.indexOf('activation_expiry_notifications');
  assert.ok(cleanupAt >= 0 && planNotificationsAt > cleanupAt);
  const cleanup = scheduled.slice(cleanupAt, planNotificationsAt);
  assert.ok(cleanup.includes("status IN ('pending','connected')"));
  assert.ok(cleanup.includes('expires_at<=?'));
  assert.ok(cleanup.includes('revoked_at=COALESCE(revoked_at,?)'));
  assert.equal(cleanup.includes('DELETE FROM router_cwmp_enrollments'), false);
});

test('expired CWMP enrollments are retired before a replacement uses the unique active-profile index', () => {
  const route = worker.split('if (url.pathname === "/api/router/cwmp/enrollments" && request.method === "POST")')[1]?.split('if (url.pathname === "/api/router/cwmp/enrollments/revoke"')[0] ?? '';
  const cleanupAt = route.indexOf("UPDATE router_cwmp_enrollments SET status='revoked'");
  const duplicateCheckAt = route.indexOf('const existing = await env.DB.prepare(');
  const insertAt = route.indexOf('INSERT INTO router_cwmp_enrollments');
  assert.ok(cleanupAt >= 0 && duplicateCheckAt > cleanupAt && insertAt > cleanupAt);
  const cleanup = route.slice(cleanupAt, duplicateCheckAt);
  assert.ok(cleanup.includes('revoked_at=COALESCE(revoked_at,?)'));
  assert.ok(cleanup.includes("status IN ('pending','connected')"));
  assert.ok(cleanup.includes('expires_at<=?'));
});

test('ACS endpoint authenticates one-time credentials and records minimal router identity only', () => {
  const route = worker.split('if (url.pathname === "/api/router/cwmp/acs")')[1]?.split('const auth = createAuth')[0] ?? '';
  for (const required of ['parseBasicAuthorization', 'verifyCwmpSecret', 'parseCwmpInform', 'matchesCwmpIdentity', "status='connected'"]) assert.ok(route.includes(required));
  assert.equal(route.includes('fetch('), false);
  assert.equal(route.includes('SetParameterValues'), false);
  assert.equal(route.includes('Reboot'), false);
});

test('ACS rejects oversized CWMP bodies while streaming instead of buffering the full request', () => {
  const route = worker.split('if (url.pathname === "/api/router/cwmp/acs")')[1]?.split('const auth = createAuth')[0] ?? '';
  assert.ok(route.includes('maxCwmpBodyBytes=65536'));
  assert.ok(route.includes('request.body.getReader()'));
  assert.ok(route.includes('chunk.value.byteLength'));
  assert.ok(route.includes('await reader.cancel()'));
  assert.equal(route.includes('request.text()'), false);
  assert.ok(route.indexOf('totalBytes>maxCwmpBodyBytes') < route.indexOf('parseCwmpInform(xml)'));
});

test('ACS accepts only XML media types and identity content encoding for non-empty payloads', () => {
  const route = worker.split('if (url.pathname === "/api/router/cwmp/acs")')[1]?.split('const auth = createAuth')[0] ?? '';
  assert.ok(route.includes('request.headers.get("content-type")'));
  assert.ok(route.includes('contentType!=="text/xml"&&contentType!=="application/xml"'));
  assert.ok(route.includes('charsetParameters.length===1'));
  assert.ok(route.includes('validCharset'));
  assert.ok(route.includes('Unsupported CWMP character encoding'));
  assert.ok(route.includes('new TextDecoder("utf-8",{fatal:true,ignoreBOM:false})'));
  assert.ok(route.includes('request.headers.get("content-encoding")'));
  assert.ok(route.includes('contentEncoding!=="identity"'));
  assert.ok(route.indexOf('if(xml.trim())') < route.indexOf('parseCwmpInform(xml)'));
  assert.ok(route.includes('if(!xml.trim())'));
  assert.ok(route.indexOf('if(xml.trim())') < route.indexOf('parseCwmpInform(xml)'));
});

test('migration stores a one-way credential hash and minimal identity evidence', () => {
  assert.ok(migration.includes('secret_hash TEXT NOT NULL'));
  assert.ok(migration.includes('observed_serial_number'));
  assert.equal(/router_password|admin_password|secret TEXT/i.test(migration), false);
});
test('Huawei TR-069 remains a candidate and not a verified full-control adapter', () => {
  assert.ok(registry.includes('protocol: "cwmp_tr069"'));
  assert.ok(registry.includes('state: "candidate"'));
  assert.ok(registry.includes('verificationStatus: "not_verified"'));
});
test('customer UI explains no-install management-plane and provider ACS warning', () => {
  assert.ok(ui.includes('No PC agent / no extra gateway'));
  assert.ok(ui.includes('management connection, not an inline traffic gateway'));
  assert.ok(ui.includes('Do not replace an existing provider-managed ACS URL'));
  assert.ok(ui.includes('Unique RouterGuard credentials'));
  assert.ok(ui.includes('Where to enter these values'));
  assert.ok(ui.includes('window.setInterval'));
  assert.ok(ui.includes('Authenticated contact count'));
  assert.ok(ui.includes('RouterGuard stores its hash, not the plaintext password'));
  assert.ok(ui.includes('not live packet inspection'));

});

test('CWMP credentials expire after 90 days and expired credentials cannot authenticate or consume router slots', () => {
  assert.ok(expiryMigration.includes('ADD COLUMN expires_at TEXT'));
  assert.ok(expiryMigration.includes('ADD COLUMN revoked_at TEXT'));
  assert.ok(expiryMigration.includes("'+90 days'"));
  assert.ok(worker.includes("AND expires_at>? LIMIT 1"));
  assert.ok(worker.includes('const expiresAt = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString()'));
  assert.ok(worker.includes('AND expires_at>?'));
  assert.ok(worker.includes('revoked_at=?'));
  assert.ok(ui.includes('Credential expires:'));
  assert.ok(ui.includes('expires automatically after 90 days'));
});

test('CWMP Inform cannot connect or queue work after enrollment expiry races with authentication', () => {
  const route = worker.split('if (url.pathname === "/api/router/cwmp/acs")')[1]?.split('const auth = createAuth')[0] ?? '';
  const informAt = route.indexOf("SET status='connected',observed_manufacturer");
  const informEnd = route.indexOf('.run();', informAt);
  assert.ok(informAt >= 0 && informEnd > informAt);
  const informUpdate = route.slice(informAt, informEnd);
  assert.ok(informUpdate.includes("AND expires_at>?"));
  assert.ok(informUpdate.includes('.bind(pollCooldownCutoff,enrollment.id,identity.manufacturer'));
  assert.ok(informUpdate.includes('enrollment.id,now,identity.serialNumber'));
  assert.ok(route.includes("MAX(COALESCE(device_info_updated_at,''),COALESCE(connected_hosts_updated_at,''),COALESCE(traffic_counters_updated_at,''),COALESCE(wifi_metadata_updated_at,''))<=?"));
  assert.ok(route.indexOf('if((result.meta?.changes??0)!==1)') > informEnd);
});

test('CWMP polling is throttled to one completed collection cycle per minute without suppressing Inform acknowledgements', () => {
  const route = worker.split('if (url.pathname === "/api/router/cwmp/acs")')[1]?.split('const auth = createAuth')[0] ?? '';
  assert.ok(route.includes('const pollCooldownCutoff=new Date(Date.parse(now)-60_000).toISOString()'));
  assert.ok(route.includes("rpc_state='idle' AND MAX(COALESCE(device_info_updated_at,''),COALESCE(connected_hosts_updated_at,''),COALESCE(traffic_counters_updated_at,''),COALESCE(wifi_metadata_updated_at,''))<=?"));
  assert.ok(route.includes("CASE WHEN (SELECT due FROM poll_due)=1 THEN 'queued' ELSE rpc_state END"));
  assert.ok(route.includes("last_inform_at=?,updated_at=?,inform_count=inform_count+1"));
  assert.ok(route.includes("rpc_host_interface_queue=CASE WHEN (SELECT due FROM poll_due)=1 THEN '[]' ELSE rpc_host_interface_queue END"));
});

test('CWMP RPC fault and parameter responses confirm their conditional database write before returning success', () => {
  const route = worker.split('if (url.pathname === "/api/router/cwmp/acs")')[1]?.split('const auth = createAuth')[0] ?? '';
  const faultAt = route.indexOf('if(enrollment.rpc_kind==="device_info"&&enrollment.rpc_profile==="igd")');
  const hostCountAt = route.indexOf('if(enrollment.rpc_kind==="hosts_count")');
  const finishAt = route.indexOf('const finishHostInventory=async');
  assert.ok(faultAt >= 0 && hostCountAt > faultAt && finishAt >= 0);
  assert.ok(route.slice(finishAt).includes("AND rpc_state='awaiting_response' AND rpc_id=? AND status IN ('pending','connected') AND expires_at>?"));
  assert.ok(route.slice(finishAt).includes('if((completed.meta?.changes??0)!==1)'));
  assert.ok(route.slice(finishAt).includes('status:409'));
});

test('ACS queues a bounded read-only connected-host RPC after DeviceInfo',()=>{
 const route=worker.split('if (url.pathname === "/api/router/cwmp/acs")')[1]?.split('const auth = createAuth')[0]??'';
 for(const value of ["rpc_state='queued'","rpc_state='awaiting_response'","readCwmpHeaderId(xml)","parseCwmpParameterValuesResponse(xml,mode)","rpc_kind='hosts_count'","rpc_kind='hosts'","normalizeTr181HostInventory","device_info_json=?"])assert.ok(route.includes(value));
 assert.ok(route.includes('enrollment.rpc_kind,enrollment.rpc_host_count||64'));
 assert.equal(route.includes("SetParameterValues"),false);assert.equal(route.includes("Reboot"),false);
});
test('CWMP RPC migration adds session state and read-only cache fields',async()=>{
 const migration=await readFile(new URL('../worker/migrations/0010_router_cwmp_readonly_rpc.sql',import.meta.url),'utf8');
 for(const field of ['rpc_state','rpc_id','rpc_namespace','device_info_json','device_info_updated_at'])assert.ok(migration.includes(field));
});


test('CWMP ACS rate-limits failed credentials by hashed Cloudflare client IP', () => {
  const route = worker.split('if (url.pathname === "/api/router/cwmp/acs")')[1]?.split('const auth = createAuth')[0] ?? '';
  assert.ok(route.includes('CF-Connecting-IP'));
  assert.ok(route.includes('crypto.subtle.digest("SHA-256"'));
  assert.ok(route.includes('router_cwmp_auth_attempts'));
  assert.ok(route.includes('attempts=attempts+1 RETURNING attempts'));
  assert.ok(route.includes('(attempt?.attempts??0)>10'));
  assert.ok(route.includes('status:429'));
  assert.ok(route.indexOf('if(!credentials)') < route.indexOf('const maxCwmpBodyBytes'));
  assert.ok(route.includes('return await rejectUnauthorized()'));
  assert.equal(route.includes('X-Forwarded-For'), false);
  assert.equal(route.includes('console.log(clientIp)'), false);
});

test('scheduled maintenance removes only stale CWMP auth throttle buckets', () => {
  const scheduled = worker.split('async scheduled(')[1]?.split('async fetch(')[0] ?? '';
  assert.ok(scheduled.includes('DELETE FROM router_cwmp_auth_attempts WHERE window_bucket<?'));
  assert.ok(scheduled.includes('Date.now()-86400000'));
  assert.ok(scheduled.indexOf('DELETE FROM router_cwmp_auth_attempts') < scheduled.indexOf('activation_expiry_notifications'));
});


test('scheduled maintenance releases abandoned CWMP RPC slots and expired credentials', () => {
  const scheduled = worker.split('async scheduled(')[1]?.split('async fetch(')[0] ?? '';
  assert.ok(scheduled.includes("rpc_state='idle',rpc_id=NULL,rpc_namespace=NULL,rpc_started_at=NULL"));
  assert.ok(scheduled.includes("rpc_state IN ('queued','awaiting_response')"));
  assert.ok(scheduled.includes("julianday(rpc_started_at)<=julianday(?,'-5 minutes')"));
  assert.ok(scheduled.includes('julianday(rpc_started_at)>julianday(?)'));
  const expired = scheduled.split("UPDATE router_cwmp_enrollments SET status='revoked'")[1]?.split(';')[0] ?? '';
  assert.ok(expired.includes("rpc_state='idle'"));
});

test('revoking a CWMP enrollment cancels pending RPC work and clears cached router data', () => {
  const route = worker.split('if (url.pathname === "/api/router/cwmp/enrollments/revoke" && request.method === "POST")')[1]?.split('if (url.pathname === "/api/router/profiles/attest"')[0] ?? '';
  assert.ok(route.includes("status='revoked',revoked_at=?,rpc_state='idle'"));
  assert.ok(route.includes('rpc_id=NULL,rpc_namespace=NULL,rpc_started_at=NULL'));
  assert.ok(route.includes('device_info_json=NULL,device_info_updated_at=NULL'));
  assert.ok(route.includes('WHERE id=? AND account_id=?'));
});

test('expired and revoked CWMP enrollments never return cached device information', () => {
  const getRoute = worker.split('if (url.pathname === "/api/router/cwmp/enrollments" && request.method === "GET")')[1]?.split('if (url.pathname === "/api/router/cwmp/enrollments" && request.method === "POST")')[0] ?? '';
  assert.ok(getRoute.includes("CASE WHEN status IN ('pending','connected') AND expires_at>? AND device_info_updated_at>=? AND device_info_updated_at<=? THEN device_info_json ELSE NULL END AS deviceInfoJson"));
  assert.ok(getRoute.includes("CASE WHEN status IN ('pending','connected') AND expires_at>? AND device_info_updated_at>=? AND device_info_updated_at<=? THEN device_info_updated_at ELSE NULL END AS deviceInfoUpdatedAt"));
  assert.ok(getRoute.includes('deviceInfoCutoff'));
  assert.ok(getRoute.includes('5 * 60 * 1000'));
  const bindSection = getRoute.slice(getRoute.lastIndexOf(').bind(') + ').bind('.length).split(').all()')[0] ?? '';
  assert.ok(bindSection.includes('snapshotCutoff'));
  assert.ok(bindSection.includes('deviceInfoCutoff'));
  assert.ok(bindSection.includes('snapshotNow'));
  assert.ok(bindSection.includes('session.user.id'));
  assert.equal((bindSection.match(/snapshotCutoff/g) ?? []).length, 8);
  assert.equal((bindSection.match(/deviceInfoCutoff/g) ?? []).length, 2);
  assert.equal((bindSection.match(/snapshotNow/g) ?? []).length, 15);
});

test('both scheduled and on-demand expiry cleanup erase cached router information and RPC state', () => {
  const scheduled = worker.split('async scheduled(')[1]?.split('async fetch(')[0] ?? '';
  const postRoute = worker.split('if (url.pathname === "/api/router/cwmp/enrollments" && request.method === "POST")')[1]?.split('if (url.pathname === "/api/router/cwmp/enrollments/revoke"')[0] ?? '';
  for (const section of [scheduled, postRoute]) {
    assert.ok(section.includes("device_info_json=NULL,device_info_updated_at=NULL"));
    assert.ok(section.includes("rpc_state='idle',rpc_id=NULL,rpc_namespace=NULL,rpc_started_at=NULL"));
    assert.ok(section.includes("rpc_profile='igd'"));
    assert.ok(section.includes("status='revoked'"));
    assert.ok(section.includes('expires_at<=?'));
  }
});

test('CWMP enrollment status and revocation require authenticator MFA', () => {
  const getRoute = worker.split('if (url.pathname === "/api/router/cwmp/enrollments" && request.method === "GET")')[1]?.split('if (url.pathname === "/api/router/cwmp/enrollments" && request.method === "POST")')[0] ?? '';
  const revokeRoute = worker.split('if (url.pathname === "/api/router/cwmp/enrollments/revoke" && request.method === "POST")')[1]?.split('if (url.pathname === "/api/router/profiles/attest"')[0] ?? '';
  assert.ok(getRoute.includes('session.user.twoFactorEnabled !== true'));
  assert.ok(getRoute.includes('authenticator-based two-factor authentication'));
  assert.ok(revokeRoute.includes('session.user.twoFactorEnabled !== true'));
  assert.ok(revokeRoute.includes('authenticator-based two-factor authentication'));
  assert.ok(revokeRoute.includes("rpc_profile='igd'"), 'manual revocation must clear any pending data-model retry');
  assert.ok(getRoute.indexOf('session.user.twoFactorEnabled !== true') < getRoute.indexOf('FROM router_cwmp_enrollments'));
  assert.ok(revokeRoute.indexOf('session.user.twoFactorEnabled !== true') < revokeRoute.indexOf('UPDATE router_cwmp_enrollments'));
});

test('CWMP parameter response parser enforces CWMP namespaces and exact parameter fields', () => {
  const valid = '<?xml version="1.0"?><soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-2" xmlns:evil="urn:attacker"><soap:Body><cwmp:GetParameterValuesResponse><cwmp:ParameterList><cwmp:ParameterValueStruct><cwmp:Name>Device.DeviceInfo.ModelName</cwmp:Name><cwmp:Value>HG8546M</cwmp:Value></cwmp:ParameterValueStruct></cwmp:ParameterList></cwmp:GetParameterValuesResponse></soap:Body></soap:Envelope>';
  assert.deepEqual(parseCwmpParameterValuesResponse(valid), { model: 'HG8546M' });
  assert.throws(() => parseCwmpParameterValuesResponse(valid.replace('<cwmp:ParameterList>', '<evil:ParameterList>').replace('</cwmp:ParameterList>', '</evil:ParameterList>')), /invalid_cwmp_parameter_values_response/);
  assert.throws(() => parseCwmpParameterValuesResponse(valid.replace('<cwmp:Name>', '<evil:Name>').replace('</cwmp:Name>', '</evil:Name>')), /invalid_cwmp_parameter_values_response/);
  assert.throws(() => parseCwmpParameterValuesResponse(valid.replace('<cwmp:Value>', '<evil:Value>').replace('</cwmp:Value>', '</evil:Value>')), /invalid_cwmp_parameter_values_response/);
  assert.throws(() => parseCwmpParameterValuesResponse(valid.replace('</cwmp:ParameterValueStruct>', '<cwmp:Name>Device.DeviceInfo.ModelName</cwmp:Name></cwmp:ParameterValueStruct>')), /invalid_cwmp_parameter_values_response/);
  const nestedDecoys = valid.replace('<cwmp:GetParameterValuesResponse>', '<cwmp:GetParameterValuesResponse><evil:Wrapper><evil:ParameterList><evil:ParameterValueStruct><evil:Name>Device.DeviceInfo.ModelName</evil:Name><evil:Value>decoy</evil:Value></evil:ParameterValueStruct></evil:ParameterList></evil:Wrapper>');
  assert.deepEqual(parseCwmpParameterValuesResponse(nestedDecoys), { model: 'HG8546M' });
});

test('CWMP read-only identity polling falls back from legacy IGD to TR-181 Device data model', () => {
  const route = worker.split('if (url.pathname === "/api/router/cwmp/acs")')[1]?.split('const auth = createAuth')[0] ?? '';
  assert.ok(dataModelMigration.includes("ADD COLUMN rpc_profile TEXT NOT NULL DEFAULT 'igd'"));
  assert.ok(dataModelMigration.includes("CHECK (rpc_profile IN ('igd','device2'))"));
  assert.ok(route.includes('rpc_profile:"igd"|"device2"'));
  assert.ok(route.includes('rpc_kind:"device_info"|"hosts_count"|"hosts"'));
  assert.ok(route.includes('rpc_profile,rpc_kind,rpc_host_count,rpc_host_interface_index,rpc_host_interface_queue,connected_hosts_json,traffic_counters_json,traffic_counters_updated_at,traffic_counters_status,wifi_inventory_json,wifi_inventory_updated_at,wifi_inventory_status FROM router_cwmp_enrollments'));
  assert.ok(route.includes('buildGetParameterValuesRequest(enrollment.rpc_id,enrollment.rpc_namespace || "urn:dslforum-org:cwmp-1-0",enrollment.rpc_profile,enrollment.rpc_kind,enrollment.rpc_host_count||64,enrollment.rpc_host_interface_index||1,metadataPaths)'));
  assert.ok(route.includes('const queueDevice2Fallback=async()'));
  assert.ok(route.includes("rpc_profile='device2'"));
  assert.ok(route.includes("AND rpc_profile='igd'"));
  assert.ok(route.includes('if(enrollment.rpc_kind==="device_info"&&enrollment.rpc_profile==="igd")return await queueDevice2Fallback()'));
  assert.ok(route.includes('requiredIdentityFields=["manufacturer","model","hardwareVersion","softwareVersion"]'));
  assert.ok(route.includes('!completeIdentity&&enrollment.rpc_profile==="igd"'));
  assert.ok(route.includes("rpc_host_interface_queue='[]',connected_hosts_json=NULL"));
});

test('CWMP RPC timeout, credential expiry and revocation reset the data-model retry state', () => {
  const scheduled = worker.split('async scheduled(')[1]?.split('async fetch(')[0] ?? '';
  const route = worker.split('if (url.pathname === "/api/router/cwmp/acs")')[1]?.split('const auth = createAuth')[0] ?? '';
  assert.ok(scheduled.includes("rpc_profile='igd'"));
  assert.ok(route.includes("rpc_profile='igd',connected_hosts_status=CASE WHEN rpc_kind IN ('hosts_count','hosts') THEN 'error' ELSE connected_hosts_status END,traffic_counters_status=CASE WHEN rpc_kind='traffic' THEN 'error' ELSE traffic_counters_status END,wifi_metadata_status=CASE WHEN rpc_kind='wifi_metadata' THEN 'error' ELSE wifi_metadata_status END,rpc_kind='device_info',rpc_host_count=0,updated_at=? WHERE id=? AND rpc_state=?"));
  assert.ok(route.includes("rpc_profile=CASE WHEN (SELECT due FROM poll_due)=1 THEN 'igd' ELSE rpc_profile END"));
  assert.ok(route.includes("rpc_started_at=CASE WHEN (SELECT due FROM poll_due)=1 THEN ? ELSE rpc_started_at END"));
});

test('CWMP enrollment rejects duplicate active serials across different browser profile IDs', () => {
  const route = worker.split('if (url.pathname === "/api/router/cwmp/enrollments" && request.method === "POST")')[1]?.split('if (url.pathname === "/api/router/cwmp/enrollments/revoke"')[0] ?? '';
  const serialCheck = route.indexOf('const duplicateSerial = await env.DB.prepare(');
  const countCheck = route.indexOf('const count = await env.DB.prepare(', serialCheck);
  const insert = route.indexOf('INSERT INTO router_cwmp_enrollments', countCheck);
  assert.ok(serialCheck >= 0 && countCheck > serialCheck && insert > countCheck);
  const check = route.slice(serialCheck, countCheck);
  assert.ok(check.includes('lower(expected_manufacturer)=lower(?)'));
  assert.ok(check.includes('lower(expected_product_class)=lower(?)'));
  assert.ok(check.includes('lower(expected_serial_number)=lower(?)'));
  assert.ok(check.includes("status IN ('pending','connected')"));
  assert.ok(check.includes('expires_at>?'));
  assert.ok(check.includes('router_already_enrolled'));
  const insertGuard = route.slice(insert, route.indexOf('.run();', insert));
  assert.ok(insertGuard.includes('lower(expected_serial_number)=lower(?)'));
  assert.ok(insertGuard.includes('lower(expected_manufacturer)=lower(?)'));
  assert.ok(insertGuard.includes('lower(expected_product_class)=lower(?)'));
  assert.ok(route.includes('const duplicateSerialRace = await env.DB.prepare('));
});

test('CWMP onboarding documentation matches mandatory serial binding and the implemented read-only fallback', () => {
  assert.ok(onboarding.includes('A serial number is mandatory'));
  assert.ok(onboarding.includes('TR-098'));
  assert.ok(onboarding.includes('TR-181'));
  assert.ok(onboarding.includes('GetParameterValues'));
  assert.equal(onboarding.includes('optional serial'), false);
  assert.ok(discovery.includes('serial number supplied at enrollment'));
  assert.ok(discovery.includes('exactly one TR-181'));
  assert.ok(discovery.includes('currently expected CWMP ID'));
  assert.ok(discovery.includes('does not authorize router control'));
  assert.equal(discovery.includes('acknowledges only the CWMP Inform'), false);
  assert.equal(discovery.includes('\\\\n\\\\n'), false);
});

test('CWMP enrollment status exposes bounded RPC progress without secrets', () => {
  const route = worker.split('if (url.pathname === "/api/router/cwmp/enrollments" && request.method === "GET")')[1]?.split('if (url.pathname === "/api/router/cwmp/enrollments" && request.method === "POST")')[0] ?? '';
  assert.ok(route.includes('rpc_state AS rpcState'));
  assert.ok(route.includes('rpc_profile AS rpcProfile'));
  assert.ok(route.includes('rpc_kind AS rpcKind'));
  assert.ok(route.includes('rpc_started_at AS rpcStartedAt'));
  assert.equal(route.includes('secret_hash'), false);
  assert.equal(route.includes('password'), false);
});


test('CWMP ACS completes bounded connected-host inventory for both TR-098 IGD and TR-181 Device2 profiles', () => {
  const acs = worker.split('if (url.pathname === "/api/router/cwmp/acs")')[1]?.split('const auth = createAuth')[0] ?? '';
  const status = worker.split('if (url.pathname === "/api/router/cwmp/enrollments" && request.method === "GET")')[1]?.split('if (url.pathname === "/api/router/cwmp/enrollments" && request.method === "POST")')[0] ?? '';

  assert.ok(connectedHostsMigration.includes("rpc_kind IN ('device_info','hosts_count','hosts')"));
  assert.ok(connectedHostsMigration.includes('rpc_host_count <= 64'));
  assert.ok(connectedHostsMigration.includes("connected_hosts_status IN ('not_requested','pending','available','empty','unsupported','error')"));

  assert.ok(acs.includes('const queueHostsCount=async():Promise<Response>'));
  assert.ok(acs.includes("rpc_profile=?,rpc_kind='hosts_count'"));
  assert.ok(acs.includes('.bind(nextId,enrollment!.rpc_profile,queuedAt,queuedAt,enrollment!.id,enrollment!.rpc_id,queuedAt)'));
  assert.ok(acs.includes('Array.from({length:4}'));
  assert.ok(acs.includes('queueHosts(Math.min(first.count,64),first.index,interfaces.slice(1)'));
  assert.ok(acs.includes('const queueDevice2HostsFallback=async():Promise<Response>'));
  assert.ok(acs.includes("rpc_profile='device2',rpc_kind='hosts_count'"));
  assert.ok(acs.includes("rpc_profile='igd' AND rpc_kind IN ('hosts_count','hosts')"));
  assert.ok(acs.includes('enrollment.rpc_profile==="igd"?await queueDevice2HostsFallback():await finishHostInventory("unsupported")'));
  assert.ok(acs.includes('if(aggregate.returnedCount===0)return await queueDevice2HostsFallback()'));
  assert.ok(acs.includes('return await queueDevice2HostsFallback()'));
  assert.ok(acs.includes('const queueHosts=async(hostCount:number,hostInterfaceIndex=1,remainingInterfaces:Array<{index:number;count:number}>=[],accumulatedHostsJson:string|null=null):Promise<Response>'));
  assert.ok(acs.includes('Math.max(1,Math.min(64,hostCount))'));
  assert.ok(acs.includes("rpc_profile=?,rpc_kind='hosts',rpc_host_count=?,rpc_host_interface_index=?"));
  assert.ok(acs.includes('normalizeTr181HostInventory(values,Math.max(1,Math.min(64,enrollment.rpc_host_count||64)),enrollment.rpc_profile,enrollment.rpc_host_interface_index||1)'));
  assert.ok(acs.includes('return await finishHostInventory("available",JSON.stringify(inventory))'));
  assert.ok(acs.includes('if(inventory.returnedCount===0)return await finishHostInventory("unsupported")'));
  assert.ok(acs.includes('finishHostInventory("unsupported")'));

  for (const field of ['END AS connectedHostsJson','END AS connectedHostsUpdatedAt','connected_hosts_status AS connectedHostsStatus']) {
    assert.ok(status.includes(field));
  }
  assert.ok(status.includes('connected_hosts_updated_at>=?'));
  assert.ok(status.includes('traffic_counters_updated_at>=?'));
  assert.ok(status.includes('wifi_inventory_updated_at>=?'));
  assert.ok(status.includes('connected_hosts_updated_at<=?'));
  assert.ok(status.includes('traffic_counters_updated_at<=?'));
  assert.ok(status.includes('wifi_inventory_updated_at<=?'));
  assert.ok(status.includes('snapshotCutoff'));
  assert.ok(status.includes('10 * 60 * 1000'));
  assert.equal(status.includes('secret_hash'), false);
});


test('ACS retries Device2 inventory when no TR-098 LAN interface reports a valid host count',()=>{
 const route=worker.split('if (url.pathname === "/api/router/cwmp/acs")')[1]?.split('const auth = createAuth')[0]??'';
 const selection=route.indexOf('const interfaces=Array.from({length:4}');
 const fallback=route.indexOf('return await queueDevice2HostsFallback()',selection);
 assert.ok(selection>=0);
 assert.ok(fallback>selection);
 assert.ok(route.includes("rpc_profile='device2',rpc_kind='hosts_count'"));
});
test('ACS discovers all four TR-098 LAN interfaces and queues every non-empty interface',()=>{
 const route=worker.split('if (url.pathname === "/api/router/cwmp/acs")')[1]?.split('const auth = createAuth')[0]??'';
 assert.ok(route.includes('rpc_host_interface_index'));
 assert.ok(route.includes('Array.from({length:4}'));
 assert.ok(route.includes('Number(item.value)>0'));
 assert.ok(route.includes('queueHosts(Math.min(first.count,64),first.index,interfaces.slice(1)'));
 assert.ok(route.includes('enrollment.rpc_host_interface_index||1'));
});

test('ACS aggregates all non-empty TR-098 LAN interfaces into one bounded inventory',()=>{
 const route=worker.split('if (url.pathname === "/api/router/cwmp/acs")')[1]?.split('const auth = createAuth')[0]??'';
 assert.ok(route.includes('interfaceIndexes:[interfaces[0].index]'));
 assert.ok(route.includes('aggregate.interfaceIndexes.push(next.index)'));
 assert.ok(route.includes('rpc_host_interface_queue'));
 assert.ok(route.includes('remaining.slice(1)'));
 assert.ok(route.includes('new Set(aggregate.hosts.map(host=>host.macAddress))'));
 assert.ok(route.includes('aggregate.hosts.length>=64'));
 assert.ok(route.includes('finishHostInventory("available",JSON.stringify(aggregate))'));
});


test('production readiness requires complete CWMP enrollment, RPC and multi-interface schema',()=>{
 const ready=worker.split('if (url.pathname === "/ready"')[1]?.split('if (url.pathname === "/api/router/cwmp/acs")')[0]??'';
 for(const required of [
  'router_cwmp_enrollments: [',
  '"expires_at"', '"rpc_state"', '"rpc_profile"', '"rpc_kind"',
  '"connected_hosts_json"', '"rpc_host_interface_index"', '"rpc_host_interface_queue"',
  'router_cwmp_auth_attempts: ["ip_hash", "window_bucket", "attempts", "created_at"]'
 ]) assert.ok(ready.includes(required), 'missing readiness requirement: '+required);
 assert.ok(ready.includes('if (!required.every((column) => available.has(column)))'));
 assert.ok(ready.includes('status: ready ? "ready" : "not-ready"'));
});


test('CWMP ACS queues, persists and exposes bounded authenticated TR-181 traffic snapshots', () => {
  const route = worker.split('if (url.pathname === "/api/router/cwmp/acs")')[1]?.split('const auth = createAuth')[0] ?? '';
  for (const required of [
    "rpc_kind='traffic'", "rpc_profile='device2'", "rpc_host_count=16",
    'normalizeTr181TrafficCounters(values,16)', 'finishTrafficInventory("unsupported")',
    'traffic_counters_json=?', "traffic_counters_status='pending'"
  ]) assert.ok(route.includes(required), required);
  assert.ok(worker.includes('AS trafficCountersJson'));
  assert.ok(worker.includes('AS trafficCountersUpdatedAt'));
  for (const field of ['traffic_counters_json', 'traffic_counters_updated_at', 'traffic_counters_status']) {
    assert.ok(trafficMigration.includes(field));
  }
  assert.ok(ui.includes('Ethernet traffic counters (TR-181 read-only snapshot)'));
  assert.ok(ui.includes('cumulative counters'));
  assert.ok(ui.includes('Display limited to 16'));
});

test('readiness reports CWMP schema independently and blocks ACS readiness when its migrations are missing', () => {
  const route = worker.split('if (url.pathname === "/ready" && request.method === "GET")')[1]?.split('if (url.pathname === "/api/router/cwmp/acs")')[0] ?? '';
  assert.ok(route.includes('let cwmpSchemaReady = false'));
  assert.ok(route.includes('requiredCwmpColumns'));
  assert.ok(route.includes('router_cwmp_enrollments'));
  assert.ok(route.includes('router_cwmp_auth_attempts'));
  assert.ok(route.includes('cwmpSchema: cwmpSchemaReady'));
  assert.ok(route.includes('databaseReady && cwmpSchemaReady && authReady'));
  assert.ok(route.includes('cwmpSchemaReady = false'));
});

test('CWMP ACS fails closed when Cloudflare source identity is unavailable for auth throttling', () => {
  const route = worker.split('if (url.pathname === "/api/router/cwmp/acs")')[1]?.split('const auth = createAuth')[0] ?? '';
  assert.ok(route.includes('if(!clientIp)return new Response("CWMP source identity unavailable.",{status:503'));
  assert.ok(route.includes('router_cwmp_auth_attempts'));
  assert.ok(route.includes('Too many CWMP authentication failures.'));
});
