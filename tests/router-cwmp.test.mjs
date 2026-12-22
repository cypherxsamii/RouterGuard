import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCwmpParameterValuesResponse, buildGetParameterValuesRequest, buildInformResponse, generateCwmpSecret, hashCwmpSecret, matchesCwmpIdentity, parseBasicAuthorization, parseCwmpInform, verifyCwmpSecret } from '../worker/src/router-cwmp.mjs';

const inform = '<?xml version="1.0" encoding="UTF-8"?>' +
  '<soap-env:Envelope xmlns:soap-env="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-0">' +
  '<soap-env:Header><cwmp:ID soap-env:mustUnderstand="1">inform-77</cwmp:ID></soap-env:Header>' +
  '<soap-env:Body><cwmp:Inform><DeviceId><Manufacturer>Huawei Technologies Co., Ltd</Manufacturer><OUI>001E10</OUI><ProductClass>HG8546M</ProductClass><SerialNumber>RG-ONT-12345</SerialNumber></DeviceId></cwmp:Inform></soap-env:Body>' +
  '</soap-env:Envelope>';

test('CWMP Inform parser extracts router-reported identity and SOAP response ID', () => {
  assert.deepEqual(parseCwmpInform(inform), {
    manufacturer: 'Huawei Technologies Co., Ltd',
    oui: '001E10',
    productClass: 'HG8546M',
    serialNumber: 'RG-ONT-12345',
    cwmpId: 'inform-77',
    cwmpNamespace: 'urn:dslforum-org:cwmp-1-0'
  });
});
test('CWMP parser rejects DTD/entity declarations and oversized bodies', () => {
  assert.throws(() => parseCwmpInform('<!DOCTYPE x [<!ENTITY y "z">]><Envelope/>'));
  assert.throws(() => parseCwmpInform('x'.repeat(65537)));
});
test('non-Inform SOAP methods are not ownership proof', () => {
  assert.equal(parseCwmpInform('<soap:Envelope xmlns:soap=\"http://schemas.xmlsoap.org/soap/envelope/\"><Body><GetRPCMethods/></Body></soap:Envelope>'), null);
});
test('CWMP secret is high entropy and only its hash is stored', async () => {
  const secret = generateCwmpSecret();
  assert.match(secret, /^[A-Za-z0-9_-]{43}$/);
  const hash = await hashCwmpSecret(secret);
  assert.notEqual(hash, secret);
  assert.equal(await verifyCwmpSecret(secret, hash), true);
  assert.equal(await verifyCwmpSecret(secret + 'x', hash), false);
});
test('Basic parser accepts only RouterGuard-issued usernames and bounded secrets', () => {
  const value = Buffer.from('rgcwmp_12345678901234567890123456789012:abcdefghijklmnopqrstuvwxyz1234567890').toString('base64');
  assert.equal(parseBasicAuthorization('Basic ' + value).username, 'rgcwmp_12345678901234567890123456789012');
  assert.equal(parseBasicAuthorization('Bearer token'), null);
  assert.equal(parseBasicAuthorization('Basic ' + Buffer.from('admin:password').toString('base64')), null);
});
test('router identity matches manufacturer, product class and optional serial', () => {
  const actual = { manufacturer: 'Huawei Technologies Co., Ltd', productClass: 'HG8546M', serialNumber: 'RG-ONT-12345' };
  assert.equal(matchesCwmpIdentity({ manufacturer: 'Huawei', productClass: 'HG8546M' }, actual), true);
  assert.equal(matchesCwmpIdentity({ manufacturer: 'Huawei', productClass: 'HG8546M', serialNumber: 'OTHER' }, actual), false);
  assert.equal(matchesCwmpIdentity({ manufacturer: 'Huawei', productClass: 'HG8145' }, actual), false);
});
test('InformResponse echoes the CPE SOAP ID and sends no write RPC', () => {
  const response = buildInformResponse('inform-77', 'urn:dslforum-org:cwmp-1-0');
  assert.match(response, /<cwmp:InformResponse>/);
  assert.ok(response.includes('<cwmp:ID soap-env:mustUnderstand="1">inform-77</cwmp:ID>'));
  assert.ok(response.includes('<MaxEnvelopes>1</MaxEnvelopes>'));
  assert.doesNotMatch(response, /SetParameterValues|Reboot|Download/);
});

test('CWMP read-only parameter parser keeps only approved TR-098 and TR-181 device information', () => {
  const response = '<soap:Envelope xmlns:soap=\"http://schemas.xmlsoap.org/soap/envelope/\"><soap:Body><GetParameterValuesResponse><ParameterList>' +
    '<ParameterValueStruct><Name>Device.DeviceInfo.Manufacturer</Name><Value>Huawei</Value></ParameterValueStruct>' +
    '<ParameterValueStruct><Name>InternetGatewayDevice.DeviceInfo.ModelName</Name><Value>HG8546M</Value></ParameterValueStruct>' +
    '<ParameterValueStruct><Name>Device.DeviceInfo.SoftwareVersion</Name><Value>V5R020C00S255</Value></ParameterValueStruct>' +
    '<ParameterValueStruct><Name>Device.DeviceInfo.UpTime</Name><Value>86400</Value></ParameterValueStruct>' +
    '<ParameterValueStruct><Name>Device.WiFi.AccessPoint.1.Security.KeyPassphrase</Name><Value>must-not-leak</Value></ParameterValueStruct>' +
    '</ParameterList></GetParameterValuesResponse></soap:Body></soap:Envelope>';
  assert.deepEqual(parseCwmpParameterValuesResponse(response), {
    manufacturer: 'Huawei', model: 'HG8546M', softwareVersion: 'V5R020C00S255', uptime: '86400'
  });
});
test('CWMP parameter response requires one namespaced SOAP Envelope root', () => {
  assert.throws(() => parseCwmpParameterValuesResponse('<soap:Envelope xmlns:soap=\"http://schemas.xmlsoap.org/soap/envelope/\"><GetParameterValuesResponse/></soap:Envelope>'), /invalid_cwmp_parameter_values_response/);
  assert.throws(() => parseCwmpParameterValuesResponse('<Envelope xmlns="urn:wrong"><GetParameterValuesResponse/></soap:Envelope>'), /invalid_cwmp_parameter_values_response/);
  assert.throws(() => parseCwmpParameterValuesResponse('<soap:Envelope xmlns:soap=\"http://schemas.xmlsoap.org/soap/envelope/\"><GetParameterValuesResponse/></soap:Envelope><Extra/>'), /invalid_cwmp_parameter_values_response/);
  assert.throws(() => parseCwmpParameterValuesResponse('<soap:Envelope xmlns:soap=\"http://schemas.xmlsoap.org/soap/envelope/\"><Body></soap:Envelope>'), /invalid_cwmp_parameter_values_response/);
});
test('CWMP read-only parameter parser rejects unsafe XML and bounds values', () => {
  assert.throws(() => parseCwmpParameterValuesResponse('<!DOCTYPE x><soap:Envelope xmlns:soap=\"http://schemas.xmlsoap.org/soap/envelope/\"><GetParameterValuesResponse/></soap:Envelope>'));
  assert.throws(() => parseCwmpParameterValuesResponse('x'.repeat(65537)));
  const response = '<soap:Envelope xmlns:soap=\"http://schemas.xmlsoap.org/soap/envelope/\"><soap:Body><GetParameterValuesResponse><ParameterList>' +
    '<ParameterValueStruct><Name>Device.DeviceInfo.UpTime</Name><Value>not-a-number</Value></ParameterValueStruct>' +
    '<ParameterValueStruct><Name>Device.DeviceInfo.ModelName</Name><Value>' + 'x'.repeat(513) + '</Value></ParameterValueStruct>' +
    '</ParameterList></GetParameterValuesResponse></soap:Body></soap:Envelope>';
  assert.deepEqual(parseCwmpParameterValuesResponse(response), {});
});

test('GetParameterValues request is read-only, namespaced and limited to device information',()=>{
 const request=buildGetParameterValuesRequest('rg-12345678','urn:dslforum-org:cwmp-1-0');
 assert.match(request,/<cwmp:GetParameterValues>/);
 assert.match(request,/InternetGatewayDevice\.DeviceInfo\.SoftwareVersion/);
 assert.match(request,/InternetGatewayDevice\.DeviceInfo\.UpTime/);
 assert.doesNotMatch(request,/SetParameterValues|Reboot|Download|Password|KeyPassphrase/);
 assert.throws(()=>buildGetParameterValuesRequest('bad','urn:dslforum-org:cwmp-1-0'));
});


test('CWMP enrollment rechecks router quota and profile uniqueness atomically at insert', () => {
  const worker = readFileSync(new URL('../worker/src/index.ts', import.meta.url), 'utf8');
  const insertStart = worker.indexOf('INSERT INTO router_cwmp_enrollments (id,account_id,router_profile_id');
  assert.notEqual(insertStart, -1);
  const insert = worker.slice(insertStart, insertStart + 1400);
  assert.ok(insert.includes('INSERT INTO router_cwmp_enrollments') && insert.includes('SELECT'));
  assert.ok(insert.includes('SELECT COUNT(*) FROM router_cwmp_enrollments'));
  assert.ok(insert.includes("status IN ('pending','connected')"));
  assert.ok(insert.includes('NOT EXISTS (SELECT 1 FROM router_cwmp_enrollments'));
  assert.ok(insert.includes('router_profile_id=?'));
  assert.ok(insert.includes('inserted.meta?.changes'));
});


test('CWMP enrollment listing and revocation are account-scoped and list redacts credentials', () => {
  const worker = readFileSync(new URL('../worker/src/index.ts', import.meta.url), 'utf8');
  const listStart = worker.indexOf('if (url.pathname === "/api/router/cwmp/enrollments" && request.method === "GET")');
  const createStart = worker.indexOf('if (url.pathname === "/api/router/cwmp/enrollments" && request.method === "POST")', listStart);
  assert.ok(listStart >= 0 && createStart > listStart);
  const listRoute = worker.slice(listStart, createStart);
  assert.match(listRoute, /FROM router_cwmp_enrollments WHERE account_id=\\?/);
  assert.match(listRoute, /\\.bind\\(session\\.user\\.id\\)\\.all\\(\\)/);
  assert.doesNotMatch(listRoute, /secret_hash|password|username/);

  const revokeStart = worker.indexOf('if (url.pathname === "/api/router/cwmp/enrollments/revoke" && request.method === "POST")');
  const revokeEnd = worker.indexOf('if (url.pathname === "/api/router/profiles/attest"', revokeStart);
  assert.ok(revokeStart >= 0 && revokeEnd > revokeStart);
  const revokeRoute = worker.slice(revokeStart, revokeEnd);
  assert.match(revokeRoute, /UPDATE router_cwmp_enrollments[\\s\\S]*?WHERE id=\\? AND account_id=\\?/);
  assert.match(revokeRoute, /\\.bind\\([^;]*enrollmentId, session\\.user\\.id/);
  assert.match(revokeRoute, /Active enrollment not found/);
});
