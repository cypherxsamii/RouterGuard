import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCwmpParameterValuesResponse, parseCwmpFaultResponse, buildGetParameterValuesRequest, buildInformResponse, generateCwmpSecret, hashCwmpSecret, matchesCwmpIdentity, parseBasicAuthorization, parseCwmpInform, verifyCwmpSecret } from '../worker/src/router-cwmp.mjs';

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
  assert.equal(parseCwmpInform('<soap:Envelope xmlns:soap=\"http://schemas.xmlsoap.org/soap/envelope/\"><soap:Body><GetRPCMethods/></soap:Body></soap:Envelope>'), null);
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
  const response = '<soap:Envelope xmlns:soap=\"http://schemas.xmlsoap.org/soap/envelope/\"><soap:Body><GetParameterValuesResponse xmlns="urn:dslforum-org:cwmp-1-0"><ParameterList>' +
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
  const response = '<soap:Envelope xmlns:soap=\"http://schemas.xmlsoap.org/soap/envelope/\"><soap:Body><GetParameterValuesResponse xmlns="urn:dslforum-org:cwmp-1-0"><ParameterList>' +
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


test('CWMP queued RPC polling and response writes stop after enrollment revocation or expiry', () => {
  const worker = readFileSync(new URL('../worker/src/index.ts', import.meta.url), 'utf8');
  const acsStart = worker.indexOf('if (url.pathname === "/api/router/cwmp/acs")');
  const authStart = worker.indexOf('const auth = createAuth(env, ctx);', acsStart);
  assert.ok(acsStart >= 0 && authStart > acsStart);
  const acs = worker.slice(acsStart, authStart);

  const poll = acs.slice(acs.indexOf("SET rpc_state='awaiting_response'"), acs.indexOf('if(identity)'));
  assert.ok(poll.includes("status IN ('pending','connected')"));
  assert.ok(poll.includes('expires_at>?'));

  const fault = acs.slice(acs.indexOf('if(/<(?:[A-Za-z0-9_.-]+:)?Fault'), acs.indexOf('if(/<(?:[A-Za-z0-9_.-]+:)?GetParameterValuesResponse'));
  assert.ok(fault.includes('queueDevice2Fallback'));
  assert.ok(fault.includes('queueHostsCount'));
  assert.ok(fault.includes('finishHostInventory("unsupported")'));
  const finishInventory = acs.slice(acs.indexOf('const finishHostInventory=async'), acs.indexOf('const maxCwmpBodyBytes'));
  assert.ok(finishInventory.includes("status IN ('pending','connected')"));
  assert.ok(finishInventory.includes('expires_at>?'));

  const response = acs.slice(acs.indexOf('SET device_info_json=?'), acs.indexOf('return new Response("Unsupported CWMP RPC message."'));
  assert.ok(response.includes("status IN ('pending','connected')"));
  assert.ok(response.includes('expires_at>?'));
});


test('CWMP Inform parser rejects SOAP and CWMP namespace spoofing', () => {
  const wrongBody = inform.replace('<soap-env:Body>', '<fake:Body xmlns:fake="urn:attacker">').replace('</soap-env:Body>', '</fake:Body>');
  assert.throws(() => parseCwmpInform(wrongBody), /invalid_cwmp_envelope/);

  const wrongInform = inform
    .replace('<cwmp:Inform>', '<fake:Inform xmlns:fake="urn:attacker">')
    .replace('</cwmp:Inform>', '</fake:Inform>');
  assert.throws(() => parseCwmpInform(wrongInform), /namespace_invalid/);
});

test('CWMP parameter response rejects SOAP and CWMP namespace spoofing', () => {
  const response = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-0"><soap:Body><cwmp:GetParameterValuesResponse><ParameterList/></cwmp:GetParameterValuesResponse></soap:Body></soap:Envelope>';
  const wrongBody = response.replace('<soap:Body>', '<fake:Body xmlns:fake="urn:attacker">').replace('</soap:Body>', '</fake:Body>');
  assert.throws(() => parseCwmpParameterValuesResponse(wrongBody), /invalid_cwmp_parameter_values_response/);
  const wrongOperation = response.replace('<cwmp:GetParameterValuesResponse>', '<fake:GetParameterValuesResponse xmlns:fake="urn:attacker">').replace('</cwmp:GetParameterValuesResponse>', '</fake:GetParameterValuesResponse>');
  assert.throws(() => parseCwmpParameterValuesResponse(wrongOperation), /namespace_invalid/);
});


test('CWMP Inform parser rejects spoofed SOAP Header and CWMP ID namespaces', () => {
  const wrongHeader = inform
    .replace('<soap-env:Header>', '<fake:Header xmlns:fake="urn:attacker">')
    .replace('</soap-env:Header>', '</fake:Header>');
  assert.throws(() => parseCwmpInform(wrongHeader), /cwmp_header_id_or_namespace_invalid/);

  const wrongId = inform.replace(
    '<cwmp:ID soap-env:mustUnderstand="1">',
    '<fake:ID xmlns:fake="urn:attacker" soap-env:mustUnderstand="1">'
  ).replace('</cwmp:ID>', '</fake:ID>');
  assert.throws(() => parseCwmpInform(wrongId), /cwmp_header_id_or_namespace_invalid/);
});


test('CWMP Inform parser rejects ambiguous duplicate device identity fields', () => {
  const duplicateManufacturer = inform.replace(
    '<Manufacturer>Huawei Technologies Co., Ltd</Manufacturer>',
    '<Manufacturer>Huawei Technologies Co., Ltd</Manufacturer><Manufacturer>Attacker supplied value</Manufacturer>'
  );
  assert.throws(() => parseCwmpInform(duplicateManufacturer), /cwmp_device_identity_invalid/);

  const duplicateSerial = inform.replace(
    '<SerialNumber>RG-ONT-12345</SerialNumber>',
    '<SerialNumber>RG-ONT-12345</SerialNumber><SerialNumber>RG-ONT-OTHER</SerialNumber>'
  );
  assert.throws(() => parseCwmpInform(duplicateSerial), /cwmp_device_identity_invalid/);
});


test('CWMP parsers reject duplicate namespace declarations on a single XML element', () => {
  const duplicateSoapNamespace = inform.replace(
    '<soap-env:Envelope xmlns:soap-env="http://schemas.xmlsoap.org/soap/envelope/"',
    '<soap-env:Envelope xmlns:soap-env="urn:attacker" xmlns:soap-env="http://schemas.xmlsoap.org/soap/envelope/"'
  );
  assert.throws(() => parseCwmpInform(duplicateSoapNamespace), /invalid_cwmp_xml_structure/);

  const duplicateOrdinaryAttribute = inform.replace(
    'xmlns:soap-env="http://schemas.xmlsoap.org/soap/envelope/"',
    'xmlns:soap-env="http://schemas.xmlsoap.org/soap/envelope/" data="first" data="second"'
  );
  assert.throws(() => parseCwmpInform(duplicateOrdinaryAttribute), /invalid_cwmp_xml_structure/);

  const unquotedAttributeValue = inform.replace(
    'xmlns:soap-env="http://schemas.xmlsoap.org/soap/envelope/"',
    'xmlns:soap-env="http://schemas.xmlsoap.org/soap/envelope/" data=unquoted'
  );
  assert.throws(() => parseCwmpInform(unquotedAttributeValue), /invalid_cwmp_xml_structure/);

  const parameterResponse = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><GetParameterValuesResponse xmlns="urn:dslforum-org:cwmp-1-0"><ParameterList/></GetParameterValuesResponse></soap:Body></soap:Envelope>';
  const duplicateOperationNamespace = parameterResponse.replace(
    '<GetParameterValuesResponse xmlns="urn:dslforum-org:cwmp-1-0"',
    '<GetParameterValuesResponse xmlns="urn:attacker" xmlns="urn:dslforum-org:cwmp-1-0"'
  );
  assert.throws(() => parseCwmpParameterValuesResponse(duplicateOperationNamespace), /invalid_cwmp_parameter_values_response/);
});

test('CWMP XML parsers reject malformed entity references and forbidden XML characters', () => {
  const malformedEntity = inform.replace('Huawei Technologies Co., Ltd', 'Huawei & Technologies');
  assert.throws(() => parseCwmpInform(malformedEntity), /invalid_cwmp_xml_entity/);

  const unknownEntity = inform.replace('Huawei Technologies Co., Ltd', 'Huawei &unknown; Technologies');
  assert.throws(() => parseCwmpInform(unknownEntity), /unsupported_cwmp_xml_entity/);

  const invalidCharacterReference = inform.replace('Huawei Technologies Co., Ltd', 'Huawei &#xFFFE;');
  assert.throws(() => parseCwmpInform(invalidCharacterReference), /invalid_cwmp_xml_character/);

  const malformedAttributeEntity = inform.replace(
    'xmlns:soap-env="http://schemas.xmlsoap.org/soap/envelope/"',
    'xmlns:soap-env="http://schemas.xmlsoap.org/soap/envelope/&broken"'
  );
  assert.throws(() => parseCwmpInform(malformedAttributeEntity), /invalid_cwmp_xml_entity/);

  const forbiddenLiteralCharacter = inform.replace('Huawei Technologies Co., Ltd', 'Huawei\u0001');
  assert.throws(() => parseCwmpInform(forbiddenLiteralCharacter), /invalid_cwmp_xml_character/);
});


test('CWMP XML parsers reject duplicate attributes by expanded namespace name', () => {
  const duplicateExpandedAttribute = inform.replace(
    '<cwmp:Inform>',
    '<cwmp:Inform xmlns:first="urn:shared" xmlns:second="urn:shared" first:role="reader" second:role="writer">'
  );
  assert.throws(() => parseCwmpInform(duplicateExpandedAttribute), /invalid_cwmp_xml_structure/);

  const unboundAttributePrefix = inform.replace(
    '<cwmp:Inform>',
    '<cwmp:Inform missing:role="reader">'
  );
  assert.throws(() => parseCwmpInform(unboundAttributePrefix), /invalid_cwmp_xml_structure/);
});

test('CWMP XML parsers reject reserved namespace URI rebinding and literal less-than in attributes', () => {
  const xmlNamespaceAlias = inform.replace(
    '<cwmp:Inform>',
    '<cwmp:Inform xmlns:alias="http://www.w3.org/XML/1998/namespace">'
  );
  assert.throws(() => parseCwmpInform(xmlNamespaceAlias), /invalid_cwmp_xml_structure/);

  const xmlnsNamespaceAlias = inform.replace(
    '<cwmp:Inform>',
    '<cwmp:Inform xmlns:alias="http://www.w3.org/2000/xmlns/">'
  );
  assert.throws(() => parseCwmpInform(xmlnsNamespaceAlias), /invalid_cwmp_xml_structure/);

  const encodedXmlNamespaceAlias = inform.replace(
    '<cwmp:Inform>',
    '<cwmp:Inform xmlns:alias="http&#58;//www.w3.org/XML/1998/namespace">'
  );
  assert.throws(() => parseCwmpInform(encodedXmlNamespaceAlias), /invalid_cwmp_xml_structure/);

  const reservedDefaultNamespace = inform.replace(
    '<cwmp:Inform>',
    '<cwmp:Inform xmlns="http://www.w3.org/XML/1998/namespace">'
  );
  assert.throws(() => parseCwmpInform(reservedDefaultNamespace), /invalid_cwmp_xml_structure/);

  const literalLessThanAttribute = inform.replace(
    '<cwmp:Inform>',
    '<cwmp:Inform note="not < valid">'
  );
  assert.throws(() => parseCwmpInform(literalLessThanAttribute), /invalid_cwmp_xml_structure/);
});


test('CWMP XML accepts only one leading XML 1.0 declaration and rejects other processing instructions', () => {
  assert.equal(parseCwmpInform(inform).serialNumber, 'RG-ONT-12345');
  assert.equal(parseCwmpInform(inform.replace('<?xml version="1.0" encoding="UTF-8"?>', '')).serialNumber, 'RG-ONT-12345');
  assert.throws(() => parseCwmpInform('<?xml version="1.0"?>' + inform));
  assert.throws(() => parseCwmpInform('<?xml version="1.1"?>' + inform.slice(inform.indexOf('<soap-env:Envelope'))));
  assert.throws(() => parseCwmpInform(inform.replace('encoding="UTF-8"', 'encoding="ISO-8859-1"')));
  assert.throws(() => parseCwmpInform('<?xml version="1.0"?><?custom value?><soap-env:Envelope xmlns:soap-env="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-0"><soap-env:Body/></soap-env:Envelope>'));
  assert.throws(() => parseCwmpInform('<soap-env:Envelope xmlns:soap-env="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-0"><?custom value?><soap-env:Body/></soap-env:Envelope>'));
});

 
test('CWMP XML parsers reject malformed comments and forbidden characters hidden in comments', () => {
  const malformedInformComment = inform.replace('<soap-env:Header>', '<!-- invalid -- comment --><soap-env:Header>');
  assert.throws(() => parseCwmpInform(malformedInformComment), /invalid_cwmp_xml_structure/);

  const unclosedInformComment = inform.replace('<soap-env:Header>', '<!-- never closed<soap-env:Header>');
  assert.throws(() => parseCwmpInform(unclosedInformComment), /invalid_cwmp_xml_structure/);

  const trailingDashComment = inform.replace('<soap-env:Header>', '<!-- invalid ending ---><soap-env:Header>');
  assert.throws(() => parseCwmpInform(trailingDashComment), /invalid_cwmp_xml_structure/);

  const invalidInformCommentCharacter = inform.replace('<soap-env:Header>', '<!-- hidden\u0001 character --><soap-env:Header>');
  assert.throws(() => parseCwmpInform(invalidInformCommentCharacter), /invalid_cwmp_xml_character/);

  const parameterResponse = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><GetParameterValuesResponse xmlns="urn:dslforum-org:cwmp-1-0"><ParameterList/></GetParameterValuesResponse></soap:Body></soap:Envelope>';
  assert.throws(() => parseCwmpParameterValuesResponse(parameterResponse.replace('<soap:Body>', '<!-- malformed -- comment --><soap:Body>')), /invalid_cwmp_xml_structure/);
  assert.equal(parseCwmpInform(inform.replace('<soap-env:Header>', '<!-- valid comment --><soap-env:Header>')).serialNumber, 'RG-ONT-12345');
});


test('CWMP XML parser bounds nesting depth and total element count', () => {
  const envelopeStart = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body>';
  const envelopeEnd = '</soap:Body></soap:Envelope>';
  const excessiveDepth = envelopeStart + '<x>'.repeat(65) + '</x>'.repeat(65) + envelopeEnd;
  assert.throws(() => parseCwmpInform(excessiveDepth), /invalid_cwmp_xml_structure/);

  const excessiveElements = envelopeStart + '<x/>'.repeat(4095) + envelopeEnd;
  assert.throws(() => parseCwmpInform(excessiveElements), /invalid_cwmp_xml_structure/);
});


test('CWMP XML parsers reject malformed qualified element and attribute names', () => {
  const multipleElementColons = inform.replace('<cwmp:Inform>', '<cwmp:bad:Inform>');
  assert.throws(() => parseCwmpInform(multipleElementColons), /invalid_cwmp_xml_structure/);

  const emptyElementLocalName = inform.replace('<cwmp:Inform>', '<cwmp:>');
  assert.throws(() => parseCwmpInform(emptyElementLocalName), /invalid_cwmp_xml_structure/);

  const multipleAttributeColons = inform.replace(
    '<cwmp:Inform>',
    '<cwmp:Inform xmlns:meta="urn:meta" meta:bad:role="reader">'
  );
  assert.throws(() => parseCwmpInform(multipleAttributeColons), /invalid_cwmp_xml_structure/);

  const invalidAttributePrefix = inform.replace(
    '<cwmp:Inform>',
    '<cwmp:Inform 1meta:role="reader">'
  );
  assert.throws(() => parseCwmpInform(invalidAttributePrefix), /invalid_cwmp_xml_structure/);
});

test('CWMP XML numeric character references accept XML whitespace and reject forbidden code points', () => {
  const tabReference = inform.replace(
    'Huawei Technologies Co., Ltd',
    'Huawei&#x9;Technologies Co., Ltd'
  );
  assert.equal(parseCwmpInform(tabReference).manufacturer, 'Huawei\tTechnologies Co., Ltd');

  const lineFeedReference = inform.replace(
    'Huawei Technologies Co., Ltd',
    'Huawei&#10;Technologies Co., Ltd'
  );
  assert.equal(parseCwmpInform(lineFeedReference).manufacturer, 'Huawei\nTechnologies Co., Ltd');

  const nullReference = inform.replace(
    'Huawei Technologies Co., Ltd',
    'Huawei&#0;Technologies Co., Ltd'
  );
  assert.throws(() => parseCwmpInform(nullReference), /invalid_cwmp_xml_character/);
});


test('CWMP Inform requires identity fields to be direct DeviceId children', () => {
  const nestedManufacturer = inform.replace(
    '<Manufacturer>Huawei Technologies Co., Ltd</Manufacturer>',
    '<Identity><Manufacturer>Huawei Technologies Co., Ltd</Manufacturer></Identity>'
  );
  assert.throws(() => parseCwmpInform(nestedManufacturer), /cwmp_device_identity_invalid/);
});

test('CWMP Inform rejects identity fields that mix namespace identities', () => {
  const mixedManufacturer = inform.replace(
    '<DeviceId>',
    '<DeviceId xmlns:attacker="urn:attacker">'
  ).replace(
    '<Manufacturer>Huawei Technologies Co., Ltd</Manufacturer>',
    '<attacker:Manufacturer>Huawei Technologies Co., Ltd</attacker:Manufacturer>'
  );
  assert.throws(() => parseCwmpInform(mixedManufacturer), /cwmp_device_identity_invalid/);

  const mixedDeviceId = inform.replace(
    '<DeviceId>',
    '<attacker:DeviceId xmlns:attacker="urn:attacker">'
  ).replace('</DeviceId>', '</attacker:DeviceId>');
  assert.throws(() => parseCwmpInform(mixedDeviceId), /cwmp_device_identity_invalid|cwmp_device_identity_missing/);
});


test('CWMP XML parsers reject non-whitespace text outside the document element', () => {
  const informWithoutDeclaration = inform.replace('<?xml version="1.0" encoding="UTF-8"?>', '');
  assert.equal(parseCwmpInform('  \n' + informWithoutDeclaration + '\n  ').serialNumber, 'RG-ONT-12345');
  assert.throws(() => parseCwmpInform('unexpected-prefix' + informWithoutDeclaration), /invalid_cwmp_xml_structure/);
  assert.throws(() => parseCwmpInform(informWithoutDeclaration + 'unexpected-suffix'), /invalid_cwmp_xml_structure/);

  const response = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><GetParameterValuesResponse xmlns="urn:dslforum-org:cwmp-1-0"><ParameterList/></GetParameterValuesResponse></soap:Body></soap:Envelope>';
  assert.deepEqual(parseCwmpParameterValuesResponse(' \n' + response + '\n '), {});
  assert.throws(() => parseCwmpParameterValuesResponse('unexpected-prefix' + response), /invalid_cwmp_parameter_values_response/);
  assert.throws(() => parseCwmpParameterValuesResponse(response + 'unexpected-suffix'), /invalid_cwmp_parameter_values_response/);
});


test('CWMP SOAP Fault responses require one namespace-valid direct SOAP Body Fault', () => {
  const valid = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><soap:Fault><faultcode>soap:Server</faultcode><faultstring>Internal error</faultstring></soap:Fault></soap:Body></soap:Envelope>';
  assert.equal(parseCwmpFaultResponse(valid), true);
  const wrongNamespace = valid.replace('<soap:Fault>', '<evil:Fault xmlns:evil="urn:attacker">').replace('</soap:Fault>', '</evil:Fault>');
  assert.throws(() => parseCwmpFaultResponse(wrongNamespace), /invalid_cwmp_fault_response/);
  const nestedFault = valid.replace('<soap:Fault>', '<soap:Wrapper><soap:Fault>').replace('</soap:Fault>', '</soap:Fault></soap:Wrapper>');
  assert.throws(() => parseCwmpFaultResponse(nestedFault), /invalid_cwmp_fault_response/);
  const headerFault = valid.replace('<soap:Body>', '<soap:Header><soap:Fault/></soap:Header><soap:Body>');
  assert.throws(() => parseCwmpFaultResponse(headerFault), /invalid_cwmp_fault_response/);
  const duplicateFault = valid.replace('</soap:Fault>', '</soap:Fault><soap:Fault/>');
  assert.throws(() => parseCwmpFaultResponse(duplicateFault), /invalid_cwmp_fault_response/);
  const missingFaultString = valid.replace('<faultstring>Internal error</faultstring>', '');
  assert.throws(() => parseCwmpFaultResponse(missingFaultString), /invalid_cwmp_fault_response/);
  const duplicateFaultCode = valid.replace('<faultstring>', '<faultcode>soap:Server</faultcode><faultstring>');
  assert.throws(() => parseCwmpFaultResponse(duplicateFaultCode), /invalid_cwmp_fault_response/);
  const emptyFaultString = valid.replace('Internal error', '  ');
  assert.throws(() => parseCwmpFaultResponse(emptyFaultString), /invalid_cwmp_fault_response/);
  const nestedFaultCode = valid.replace('<faultcode>soap:Server</faultcode>', '<faultcode><soap:Server/></faultcode>');
  assert.throws(() => parseCwmpFaultResponse(nestedFaultCode), /invalid_cwmp_fault_response/);
  const namespacedFaultString = valid.replace('<faultstring>', '<evil:faultstring xmlns:evil="urn:attacker">').replace('</faultstring>', '</evil:faultstring>');
  assert.throws(() => parseCwmpFaultResponse(namespacedFaultString), /invalid_cwmp_fault_response/);
  const invalidFaultCode = valid.replace('soap:Server', 'not a QName');
  assert.throws(() => parseCwmpFaultResponse(invalidFaultCode), /invalid_cwmp_fault_response/);
  const unboundFaultCodePrefix = valid.replace('soap:Server', 'missing:Server');
  assert.throws(() => parseCwmpFaultResponse(unboundFaultCodePrefix), /invalid_cwmp_fault_response/);
  const locallyBoundFaultCodePrefix = valid.replace(
    '<soap:Fault>',
    '<soap:Fault xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">'
  ).replace('soap:Server', 'soap:Server');
  assert.equal(parseCwmpFaultResponse(locallyBoundFaultCodePrefix), true);
});

test('CWMP parameter parser only reads direct ParameterList and ParameterValueStruct children', () => {
  const response = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><GetParameterValuesResponse xmlns="urn:dslforum-org:cwmp-1-0"><ParameterList>' +
    '<Wrapper><ParameterValueStruct><Name>Device.DeviceInfo.ModelName</Name><Value>spoofed-nested-model</Value></ParameterValueStruct></Wrapper>' +
    '<ParameterValueStruct><Wrapper><Name>Device.DeviceInfo.Manufacturer</Name></Wrapper><Value>spoofed-nested-manufacturer</Value></ParameterValueStruct>' +
    '<ParameterValueStruct><Name>Device.DeviceInfo.SoftwareVersion</Name><Value>V1.2</Value></ParameterValueStruct>' +
    '</ParameterList><Wrapper><ParameterList><ParameterValueStruct><Name>Device.DeviceInfo.ModelName</Name><Value>spoofed-nested-list</Value></ParameterValueStruct></ParameterList></Wrapper></GetParameterValuesResponse></soap:Body></soap:Envelope>';
  assert.deepEqual(parseCwmpParameterValuesResponse(response), { softwareVersion: 'V1.2' });

  const duplicateFields = response.replace(
    '<Name>Device.DeviceInfo.SoftwareVersion</Name>',
    '<Name>Device.DeviceInfo.SoftwareVersion</Name><Name>Device.DeviceInfo.ModelName</Name>'
  );
  assert.deepEqual(parseCwmpParameterValuesResponse(duplicateFields), {});
});


test('Basic authorization rejects oversized, malformed and non-canonical credentials before decoding', () => {
  const valid = Buffer.from('rgcwmp_12345678901234567890123456789012:abcdefghijklmnopqrstuvwxyz1234567890').toString('base64');
  assert.equal(parseBasicAuthorization('Basic ' + valid).password, 'abcdefghijklmnopqrstuvwxyz1234567890');
  assert.equal(parseBasicAuthorization('Basic  ' + valid), null);
  assert.equal(parseBasicAuthorization('Basic ' + valid.replace(/=$/, '')), null);
  assert.equal(parseBasicAuthorization('Basic ' + valid.slice(0, -2) + '!!'), null);
  assert.equal(parseBasicAuthorization('Basic ' + 'A'.repeat(289)), null);
  assert.equal(parseBasicAuthorization('Basic ' + valid + ' '), null);
  assert.equal(parseBasicAuthorization('Basic ' + Buffer.from('rgcwmp_12345678901234567890123456789012:' + 'x'.repeat(129)).toString('base64')), null);
});
