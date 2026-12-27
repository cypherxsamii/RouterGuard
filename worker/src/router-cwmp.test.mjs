import test from "node:test";
import assert from "node:assert/strict";
import { buildTr181WifiMetadataParameterPaths, buildTr098WifiMetadataParameterPaths, normalizeWifiMetadata } from "./router-cwmp-wifi.mjs";
import { buildGetParameterValuesRequest, buildInformResponse, matchesCwmpIdentity, parseBasicAuthorization, parseCwmpFaultResponse, parseCwmpInform, parseCwmpParameterValuesResponse, readCwmpHeaderId } from "./router-cwmp.mjs";

const inform = (overrides = {}) => {
  const fields = { Manufacturer: "Example Networks", OUI: "A1B2C3", ProductClass: "HG-Example", SerialNumber: "SN-12345", ...overrides };
  return `<?xml version="1.0"?>
  <soap:Envelope xmlns:soap=\"http://schemas.xmlsoap.org/soap/envelope/\" xmlns:cwmp="urn:dslforum-org:cwmp-1-2">
    <soap:Header><cwmp:ID soap:mustUnderstand="1">inform-12345678</cwmp:ID></soap:Header><soap:Body><cwmp:Inform><DeviceId>
      <Manufacturer>${fields.Manufacturer}</Manufacturer><OUI>${fields.OUI}</OUI><ProductClass>${fields.ProductClass}</ProductClass><SerialNumber>${fields.SerialNumber}</SerialNumber>
    </DeviceId></cwmp:Inform></soap:Body></soap:Envelope>`;
};

test("parses a valid namespaced Inform identity and decodes XML text", () => {
  const parsed = parseCwmpInform(inform({ Manufacturer: "Example &amp; Networks" }));
  assert.equal(parsed.manufacturer, "Example & Networks");
  assert.equal(parsed.oui, "A1B2C3");
  assert.equal(parsed.productClass, "HG-Example");
  assert.equal(parsed.serialNumber, "SN-12345");
  assert.equal(parsed.cwmpId, "inform-12345678");
  assert.equal(parsed.cwmpNamespace, "urn:dslforum-org:cwmp-1-2");
});

test("Inform Header ID must use the same CWMP namespace as the Inform operation", () => {
  const valid = inform();
  const alternatePrefix = valid
    .replaceAll("cwmp:", "acs:")
    .replace('xmlns:cwmp=', 'xmlns:acs=');
  assert.equal(parseCwmpInform(alternatePrefix).cwmpNamespace, "urn:dslforum-org:cwmp-1-2");
  const mismatchedHeader = valid
    .replace('xmlns:cwmp="urn:dslforum-org:cwmp-1-2"', 'xmlns:cwmp="urn:dslforum-org:cwmp-1-1" xmlns:other="urn:dslforum-org:cwmp-1-2"')
    .replace("<cwmp:ID ", "<other:ID ")
    .replace("</cwmp:ID>", "</other:ID>");
  assert.throws(() => parseCwmpInform(mismatchedHeader), /cwmp_header_id_or_namespace_invalid/);
});

test("Inform parser accepts an equivalent SOAP Header namespace prefix end to end", () => {
  const valid = inform().replace("<soap:Header>", '<env:Header xmlns:env="http://schemas.xmlsoap.org/soap/envelope/">')
    .replace("</soap:Header>", "</env:Header>");
  assert.equal(parseCwmpInform(valid).cwmpId, "inform-12345678");
});

test("rejects malformed, incomplete, unsupported and oversized Inform messages", () => {
  assert.throws(() => parseCwmpInform("<Envelope/>"), /invalid_cwmp_envelope/);
  assert.throws(() => parseCwmpInform(inform().replace("<SerialNumber>", "<SerialNo>").replace("</SerialNumber>", "</SerialNo>")), /device_identity_invalid/);
  assert.throws(() => parseCwmpInform(inform().replace("cwmp-1-2", "cwmp-2-0")), /namespace_invalid/);
  assert.throws(() => parseCwmpInform("<!DOCTYPE x [<!ENTITY e SYSTEM 'file:///etc/passwd'>]>" + inform()), /unsupported_cwmp_xml_declaration/);
  assert.throws(() => parseCwmpInform("x".repeat(65537)), /cwmp_body_too_large/);
});

test("Inform parser ignores nested Inform operations that are not direct SOAP Body children", () => {
  const nested = inform().replace("<soap:Body><cwmp:Inform>", "<soap:Body><Wrapper><cwmp:Inform>")
    .replace("</cwmp:Inform></soap:Body>", "</cwmp:Inform></Wrapper></soap:Body>");
  assert.equal(parseCwmpInform(nested), null);
});

test("Inform parser reads DeviceId only from the single Inform operation in SOAP Body", () => {
  const valid = inform();
  const withDecoys = valid.replace("<soap:Body>", "<soap:Body><DeviceId><Manufacturer>Outside</Manufacturer></DeviceId>")
    .replace("</soap:Body>", "<DeviceId><Manufacturer>Also Outside</Manufacturer></DeviceId></soap:Body>");
  assert.equal(parseCwmpInform(withDecoys).manufacturer, "Example Networks");
  const headerOnly = valid.replace("<soap:Body><cwmp:Inform>", "<soap:Body>").replace("</cwmp:Inform>", "");
  assert.equal(parseCwmpInform(headerOnly), null);
  const duplicate = valid.replace("</cwmp:Inform>", "</cwmp:Inform><cwmp:Inform><DeviceId/></cwmp:Inform>");
  assert.throws(() => parseCwmpInform(duplicate), /invalid_cwmp_inform_operation/);
});

test("CWMP Inform transaction ID must be unique and scoped to SOAP Header", () => {
  const valid = inform();
  const bodyDecoy = valid.replace("</cwmp:Inform>", "<ID>decoy-12345678</ID></cwmp:Inform>");
  assert.equal(parseCwmpInform(bodyDecoy).cwmpId, "inform-12345678");
  const duplicateHeaderId = valid.replace("</soap:Header>", '<cwmp:ID soap:mustUnderstand="1">second-12345678</cwmp:ID></soap:Header>');
  assert.throws(() => parseCwmpInform(duplicateHeaderId), /cwmp_header_id_or_namespace_invalid/);
  const missingHeaderId = valid.replace('<cwmp:ID soap:mustUnderstand="1">inform-12345678</cwmp:ID>', "");
  assert.throws(() => parseCwmpInform(missingHeaderId), /cwmp_header_id_or_namespace_invalid/);
});

test("rejects DeviceId values outside Inform and duplicate DeviceId entries", () => {
  const outside = inform().replace("<cwmp:Inform><DeviceId>", "<cwmp:Inform>")
    .replace("</DeviceId></cwmp:Inform>", "</cwmp:Inform><DeviceId><Manufacturer>Outside</Manufacturer></DeviceId>");
  assert.throws(() => parseCwmpInform(outside), /cwmp_device_identity_missing/);
  const duplicate = inform().replace("</DeviceId>", "</DeviceId><DeviceId/>");
  assert.throws(() => parseCwmpInform(duplicate), /cwmp_device_identity_missing/);
});

test("rejects unsupported and invalid XML entities", () => {
  assert.throws(() => parseCwmpInform(inform({ Manufacturer: "&xxe;" })), /unsupported_cwmp_xml_entity/);
  assert.throws(() => parseCwmpInform(inform({ Manufacturer: "&#x1;" })), /invalid_cwmp_xml_character/);
});

test("identity matching requires manufacturer and product class and checks enrolled serial", () => {
  const expected = { manufacturer: "Example Networks", productClass: "HG-Example", serialNumber: "SN-12345" };
  const actual = { manufacturer: "Example Networks Inc.", productClass: "HG-Example", serialNumber: "SN-12345" };
  assert.equal(matchesCwmpIdentity(expected, actual), true);
  assert.equal(matchesCwmpIdentity(expected, { ...actual, serialNumber: "SN-99999" }), false);
  assert.equal(matchesCwmpIdentity(expected, { ...actual, productClass: "Other" }), false);
  assert.equal(matchesCwmpIdentity(expected, { ...actual, manufacturer: "Unknown" }), false);
});

test("parameter parser returns only allowlisted read-only fields", () => {
  const xml = `<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-0"><soap:Body><cwmp:GetParameterValuesResponse><ParameterList>
    <ParameterValueStruct><Name>InternetGatewayDevice.DeviceInfo.ModelName</Name><Value>HG-Example</Value></ParameterValueStruct>
    <ParameterValueStruct><Name>InternetGatewayDevice.DeviceInfo.UpTime</Name><Value>12345</Value></ParameterValueStruct>
    <ParameterValueStruct><Name>InternetGatewayDevice.Users.User.1.Password</Name><Value>secret</Value></ParameterValueStruct>
  </ParameterList></cwmp:GetParameterValuesResponse></soap:Body></soap:Envelope>`;
  assert.deepEqual(parseCwmpParameterValuesResponse(xml), { model: "HG-Example", uptime: "12345" });
});

test("parameter parser rejects duplicate allowlisted values instead of choosing an ambiguous first value", () => {
  const duplicate = `<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-0"><soap:Body><cwmp:GetParameterValuesResponse><ParameterList>
    <ParameterValueStruct><Name>InternetGatewayDevice.DeviceInfo.ModelName</Name><Value>HG-Example</Value></ParameterValueStruct>
    <ParameterValueStruct><Name>InternetGatewayDevice.DeviceInfo.ModelName</Name><Value>Other-Model</Value></ParameterValueStruct>
  </ParameterList></cwmp:GetParameterValuesResponse></soap:Body></soap:Envelope>`;
  assert.throws(() => parseCwmpParameterValuesResponse(duplicate), /duplicate_cwmp_parameter_value/);
});

test("parameter response must be a direct SOAP Body child", () => {
  const nested = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-0"><soap:Body><Wrapper><cwmp:GetParameterValuesResponse><ParameterList/></cwmp:GetParameterValuesResponse></Wrapper></soap:Body></soap:Envelope>';
  assert.throws(() => parseCwmpParameterValuesResponse(nested), /invalid_cwmp_parameter_values_response/);
});

test("parameter response rejects a Header outside the SOAP Envelope namespace", () => {
  const valid = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-0"><soap:Header/><soap:Body><cwmp:GetParameterValuesResponse><ParameterList/></cwmp:GetParameterValuesResponse></soap:Body></soap:Envelope>';
  assert.deepEqual(parseCwmpParameterValuesResponse(valid), {});
  const foreignHeader = valid.replace("<soap:Header/>", '<fake:Header xmlns:fake="urn:attacker:namespace"/>');
  assert.throws(() => parseCwmpParameterValuesResponse(foreignHeader), /invalid_cwmp_parameter_values_response/);
});

test("parameter response accepts an equivalent SOAP Header namespace prefix", () => {
  const valid = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-0" xmlns:env="http://schemas.xmlsoap.org/soap/envelope/"><env:Header/><soap:Body><cwmp:GetParameterValuesResponse><ParameterList/></cwmp:GetParameterValuesResponse></soap:Body></soap:Envelope>';
  assert.deepEqual(parseCwmpParameterValuesResponse(valid), {});
  const locallyDeclared = valid
    .replace(' xmlns:env="http://schemas.xmlsoap.org/soap/envelope/"', '')
    .replace('<env:Header/>', '<env:Header xmlns:env="http://schemas.xmlsoap.org/soap/envelope/"/>');
  assert.deepEqual(parseCwmpParameterValuesResponse(locallyDeclared), {});
});

test("parameter response rejects unexpected SOAP Envelope children and duplicate Body elements", () => {
  const valid = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-0"><soap:Body><cwmp:GetParameterValuesResponse><ParameterList/></cwmp:GetParameterValuesResponse></soap:Body></soap:Envelope>';
  assert.throws(() => parseCwmpParameterValuesResponse(valid.replace("<soap:Body>", "<soap:Metadata/><soap:Body>")), /invalid_cwmp_parameter_values_response/);
  assert.throws(() => parseCwmpParameterValuesResponse(valid.replace("</soap:Body>", "</soap:Body><soap:Body/>")), /invalid_cwmp_parameter_values_response/);
});

test("parameter parser rejects invalid envelopes, declarations and excessive parameter counts", () => {
  assert.throws(() => parseCwmpParameterValuesResponse("<Envelope/>"), /invalid_cwmp_parameter_values_response/);
  assert.throws(() => parseCwmpParameterValuesResponse("<!DOCTYPE x><Envelope/>"), /unsupported_cwmp_xml_declaration/);
  const entries = Array.from({ length: 101 }, () => "<ParameterValueStruct><Name>Unknown</Name><Value>x</Value></ParameterValueStruct>").join("");
  assert.throws(() => parseCwmpParameterValuesResponse("<soap:Envelope xmlns:soap=\"http://schemas.xmlsoap.org/soap/envelope/\"><soap:Body><cwmp:GetParameterValuesResponse xmlns:cwmp=\"urn:dslforum-org:cwmp-1-0\"><ParameterList>" + entries + "</ParameterList></cwmp:GetParameterValuesResponse></soap:Body></soap:Envelope>"), /cwmp_parameter_count_exceeded/);
});

test("response builders validate headers and escape response IDs", () => {
  assert.throws(() => buildGetParameterValuesRequest("bad id", "urn:dslforum-org:cwmp-1-0"), /invalid_cwmp_request_header/);
  assert.throws(() => buildGetParameterValuesRequest("valid-id-123", "urn:invalid"), /invalid_cwmp_request_header/);
  assert.match(buildInformResponse("id<&>", "urn:dslforum-org:cwmp-1-0"), /id&lt;&amp;&gt;/);
  assert.throws(() => buildInformResponse("id\u0001", "urn:dslforum-org:cwmp-1-0"), /invalid_cwmp_response_header/);
  assert.throws(() => buildInformResponse("id\uD800", "urn:dslforum-org:cwmp-1-0"), /invalid_cwmp_response_header/);
  const soap = "<soap:Envelope xmlns:soap=\"http://schemas.xmlsoap.org/soap/envelope/\"><soap:Header><cwmp:ID xmlns:cwmp=\"urn:dslforum-org:cwmp-1-2\" soap:mustUnderstand=\"1\">rpc-12345678</cwmp:ID></soap:Header><soap:Body><ID>body-decoy-12345678</ID></soap:Body></soap:Envelope>";
  assert.equal(readCwmpHeaderId(soap), "rpc-12345678");
  assert.throws(() => readCwmpHeaderId(soap.replace("<soap:Header>", "<soap:Header><ID>second-12345678</ID>")), /invalid_cwmp_xml/);
  assert.throws(() => readCwmpHeaderId(soap.replace("<cwmp:ID xmlns:cwmp=\"urn:dslforum-org:cwmp-1-2\" soap:mustUnderstand=\"1\">rpc-12345678</cwmp:ID>", "")), /invalid_cwmp_xml/);
  assert.throws(() => readCwmpHeaderId("<Envelope xmlns=\"http://schemas.xmlsoap.org/soap/envelope/\"><ID>rpc-12345678</ID></Envelope>"), /invalid_cwmp_xml/);
});

test("read-only GetParameterValues builder supports IGD and TR-181 Device data models", () => {
  const igd = buildGetParameterValuesRequest("rpc-profile-12345678", "urn:dslforum-org:cwmp-1-0", "igd");
  const device2 = buildGetParameterValuesRequest("rpc-profile-12345678", "urn:dslforum-org:cwmp-1-0", "device2");
  assert.match(igd, /InternetGatewayDevice\.DeviceInfo\.Manufacturer/);
  assert.match(igd, /InternetGatewayDevice\.DeviceInfo\.UpTime/);
  assert.match(device2, /Device\.DeviceInfo\.Manufacturer/);
  assert.match(device2, /Device\.DeviceInfo\.UpTime/);
  assert.doesNotMatch(device2, /InternetGatewayDevice/);
  assert.throws(() => buildGetParameterValuesRequest("rpc-profile-12345678", "urn:dslforum-org:cwmp-1-0", "unsupported"), /invalid_cwmp_request_header/);
});

test("TR-181 traffic counter RPC builder is bounded and read-only", () => {
  const request = buildGetParameterValuesRequest("rpc-traffic-12345678", "urn:dslforum-org:cwmp-1-0", "device2", "traffic", 2);
  assert.match(request, /Device\.Ethernet\.InterfaceNumberOfEntries/);
  assert.match(request, /Device\.Ethernet\.Interface\.1\.Stats\.BytesSent/);
  assert.match(request, /Device\.Ethernet\.Interface\.2\.Stats\.PacketsReceived/);
  assert.doesNotMatch(request, /SetParameterValues|Password|Secret|Enable/);
  assert.throws(() => buildGetParameterValuesRequest("rpc-traffic-12345678", "urn:dslforum-org:cwmp-1-0", "igd", "traffic", 1), /invalid_cwmp_request_header/);
  assert.throws(() => buildGetParameterValuesRequest("rpc-traffic-12345678", "urn:dslforum-org:cwmp-1-0", "device2", "traffic", 17), /invalid_cwmp_request_header/);
});

test("TR-181 traffic parser accepts only bounded Ethernet statistics paths", () => {
  const xml = `<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-0"><soap:Header><cwmp:ID soap:mustUnderstand="1">rpc-traffic-12345678</cwmp:ID></soap:Header><soap:Body><cwmp:GetParameterValuesResponse><ParameterList>
    <ParameterValueStruct><Name>Device.Ethernet.InterfaceNumberOfEntries</Name><Value>1</Value></ParameterValueStruct>
    <ParameterValueStruct><Name>Device.Ethernet.Interface.1.Name</Name><Value>wan0</Value></ParameterValueStruct>
    <ParameterValueStruct><Name>Device.Ethernet.Interface.1.Status</Name><Value>Up</Value></ParameterValueStruct>
    <ParameterValueStruct><Name>Device.Ethernet.Interface.1.Stats.BytesSent</Name><Value>18446744073709551615</Value></ParameterValueStruct>
    <ParameterValueStruct><Name>Device.Ethernet.Interface.1.Stats.BytesReceived</Name><Value>123456</Value></ParameterValueStruct>
    <ParameterValueStruct><Name>Device.Ethernet.Interface.1.Stats.PacketsSent</Name><Value>42</Value></ParameterValueStruct>
    <ParameterValueStruct><Name>Device.Ethernet.Interface.1.Stats.PacketsReceived</Name><Value>99</Value></ParameterValueStruct>
    <ParameterValueStruct><Name>Device.Users.User.1.Password</Name><Value>must-not-be-returned</Value></ParameterValueStruct>
  </ParameterList></cwmp:GetParameterValuesResponse></soap:Body></soap:Envelope>`;
  assert.deepEqual(parseCwmpParameterValuesResponse(xml, "traffic"), {
    "Device.Ethernet.InterfaceNumberOfEntries": "1",
    "Device.Ethernet.Interface.1.Name": "wan0",
    "Device.Ethernet.Interface.1.Status": "Up",
    "Device.Ethernet.Interface.1.Stats.BytesSent": "18446744073709551615",
    "Device.Ethernet.Interface.1.Stats.BytesReceived": "123456",
    "Device.Ethernet.Interface.1.Stats.PacketsSent": "42",
    "Device.Ethernet.Interface.1.Stats.PacketsReceived": "99"
  });
  const duplicate = xml.replace("</ParameterList>", '<ParameterValueStruct><Name>Device.Ethernet.Interface.1.Stats.BytesSent</Name><Value>1</Value></ParameterValueStruct></ParameterList>');
  assert.throws(() => parseCwmpParameterValuesResponse(duplicate, "traffic"), /duplicate_cwmp_parameter_value/);
});

test("CWMP SOAP Header may use a different prefix when it resolves to the SOAP namespace", () => {
  const valid = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-2" xmlns:env="http://schemas.xmlsoap.org/soap/envelope/"><env:Header><cwmp:ID soap:mustUnderstand="1">rpc-12345678</cwmp:ID></env:Header><soap:Body/></soap:Envelope>';
  assert.equal(readCwmpHeaderId(valid), "rpc-12345678");
  const localHeaderNamespace = valid
    .replace(' xmlns:env="http://schemas.xmlsoap.org/soap/envelope/"', '')
    .replace('<env:Header>', '<env:Header xmlns:env="http://schemas.xmlsoap.org/soap/envelope/">');
  assert.equal(readCwmpHeaderId(localHeaderNamespace), "rpc-12345678");
  const foreignHeader = valid.replace('xmlns:env="http://schemas.xmlsoap.org/soap/envelope/"', 'xmlns:env="urn:attacker:namespace"');
  assert.throws(() => readCwmpHeaderId(foreignHeader), /invalid_cwmp_xml/);
});

test("CWMP RPC Header and ID must use their SOAP and CWMP namespaces", () => {
  const valid = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-2"><soap:Header><cwmp:ID soap:mustUnderstand="1">rpc-12345678</cwmp:ID></soap:Header><soap:Body/></soap:Envelope>';
  assert.equal(readCwmpHeaderId(valid), "rpc-12345678");
  const wrongHeaderNamespace = valid.replace('xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"', 'xmlns:soap="urn:attacker:namespace"');
  assert.throws(() => readCwmpHeaderId(wrongHeaderNamespace), /invalid_cwmp_xml/);
  const wrongHeaderPrefix = valid.replace("<soap:Header>", '<fake:Header xmlns:fake="urn:attacker:namespace">').replace("</soap:Header>", "</fake:Header>");
  assert.throws(() => readCwmpHeaderId(wrongHeaderPrefix), /invalid_cwmp_xml/);
  const wrongIdNamespace = valid.replace('xmlns:cwmp="urn:dslforum-org:cwmp-1-2"', 'xmlns:cwmp="urn:attacker:namespace"');
  assert.throws(() => readCwmpHeaderId(wrongIdNamespace), /invalid_cwmp_xml/);
  const unqualifiedId = valid.replace('<cwmp:ID soap:mustUnderstand="1">', '<ID soap:mustUnderstand="1">').replace("</cwmp:ID>", "</ID>");
  assert.throws(() => readCwmpHeaderId(unqualifiedId), /invalid_cwmp_xml/);
});

test("Basic auth parser rejects malformed and weak credentials", () => {
  assert.equal(parseBasicAuthorization("Bearer token"), null);
  assert.equal(parseBasicAuthorization("Basic !!!"), null);
  assert.equal(parseBasicAuthorization("Basic " + btoa("rgcwmp_short:weak")), null);
  const username = "rgcwmp_" + "a".repeat(24), password = "p".repeat(40);
  assert.deepEqual(parseBasicAuthorization("Basic " + btoa(username + ":" + password)), { username, password });
});

test("parameter parser rejects malformed ParameterValueStruct records", () => {
  const envelope = (struct) => '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-0"><soap:Body><cwmp:GetParameterValuesResponse><ParameterList>' + struct + '</ParameterList></cwmp:GetParameterValuesResponse></soap:Body></soap:Envelope>';
  const validName = '<Name>InternetGatewayDevice.DeviceInfo.ModelName</Name>';
  const validValue = '<Value>HG-Example</Value>';
  assert.throws(() => parseCwmpParameterValuesResponse(envelope('<ParameterValueStruct>' + validName + validName + validValue + '</ParameterValueStruct>')), /invalid_cwmp_parameter_values_response/);
  assert.throws(() => parseCwmpParameterValuesResponse(envelope('<ParameterValueStruct>' + validName + validValue + validValue + '</ParameterValueStruct>')), /invalid_cwmp_parameter_values_response/);
  assert.deepEqual(parseCwmpParameterValuesResponse(envelope('<ParameterValueStruct>' + validName + '</ParameterValueStruct><ParameterValueStruct>' + validName + validValue + '</ParameterValueStruct>')), { model: 'HG-Example' });
  assert.throws(() => parseCwmpParameterValuesResponse(envelope('<ParameterValueStruct>' + validName + validValue + '<Unexpected/></ParameterValueStruct>')), /invalid_cwmp_parameter_values_response/);
});


test("parameter response ignores unknown extension elements outside and inside ParameterList", () => {
  const valid = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-0"><soap:Body><cwmp:GetParameterValuesResponse><ParameterList><ParameterValueStruct><Name>InternetGatewayDevice.DeviceInfo.ModelName</Name><Value>HG-Example</Value></ParameterValueStruct></ParameterList></cwmp:GetParameterValuesResponse></soap:Body></soap:Envelope>';
  const responseExtension = valid.replace("<ParameterList>", "<Unexpected/><ParameterList>");
  assert.deepEqual(parseCwmpParameterValuesResponse(responseExtension), { model: "HG-Example" });
  const listDecoy = valid.replace("<ParameterList>", "<ParameterList><Unexpected/>");
  assert.deepEqual(parseCwmpParameterValuesResponse(listDecoy), { model: "HG-Example" });
  const listStart = valid.indexOf("<ParameterList>");
  const listEnd = valid.indexOf("</ParameterList>") + "</ParameterList>".length;
  const validEmpty = valid.slice(0, listStart) + "<ParameterList/>" + valid.slice(listEnd);
  assert.deepEqual(parseCwmpParameterValuesResponse(validEmpty), {});
  const extraBodySibling = valid.replace("</cwmp:GetParameterValuesResponse>", "</cwmp:GetParameterValuesResponse><soap:Metadata/>");
  assert.throws(() => parseCwmpParameterValuesResponse(extraBodySibling), /invalid_cwmp_parameter_values_response/);
  const duplicateResponse = valid.replace("</cwmp:GetParameterValuesResponse>", "</cwmp:GetParameterValuesResponse><cwmp:GetParameterValuesResponse><ParameterList/></cwmp:GetParameterValuesResponse>");
  assert.throws(() => parseCwmpParameterValuesResponse(duplicateResponse), /invalid_cwmp_parameter_values_response/);
});

test("SOAP Fault parser validates Envelope child order and optional Header namespace", () => {
  const valid = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><soap:Fault><faultcode>soap:Server</faultcode><faultstring>Temporary failure</faultstring></soap:Fault></soap:Body></soap:Envelope>';
  assert.equal(parseCwmpFaultResponse(valid), true);
  const alternateSoapPrefix = valid.replace("xmlns:soap=", "xmlns:env=").replaceAll("soap:", "env:");
  assert.equal(parseCwmpFaultResponse(alternateSoapPrefix), true);
  const foreignFaultCode = valid.replace("<soap:Body>", '<soap:Body xmlns:evil="urn:attacker:namespace">').replace("soap:Server", "evil:Server");
  assert.throws(() => parseCwmpFaultResponse(foreignFaultCode), /invalid_cwmp_fault_response/);
  const unqualifiedFaultCode = valid.replace("soap:Server", "Server");
  assert.throws(() => parseCwmpFaultResponse(unqualifiedFaultCode), /invalid_cwmp_fault_response/);
  const withHeader = valid.replace("<soap:Body>", "<soap:Header/><soap:Body>");
  assert.equal(parseCwmpFaultResponse(withHeader), true);
  const foreignHeader = valid.replace("<soap:Body>", '<fake:Header xmlns:fake="urn:attacker:namespace"/><soap:Body>');
  assert.throws(() => parseCwmpFaultResponse(foreignHeader), /invalid_cwmp_fault_response/);
  const misplacedHeader = valid.replace("<soap:Body>", "<soap:Metadata/><soap:Header/><soap:Body>");
  assert.throws(() => parseCwmpFaultResponse(misplacedHeader), /invalid_cwmp_fault_response/);
  const duplicateBody = valid.replace("</soap:Body>", "</soap:Body><soap:Body/>");
  assert.throws(() => parseCwmpFaultResponse(duplicateBody), /invalid_cwmp_fault_response/);
  const unexpectedChild = valid.replace("<soap:Body>", "<soap:Metadata/><soap:Body>");
  assert.throws(() => parseCwmpFaultResponse(unexpectedChild), /invalid_cwmp_fault_response/);
  const extraBodySibling = valid.replace("</soap:Fault>", "</soap:Fault><soap:Metadata/>");
  assert.throws(() => parseCwmpFaultResponse(extraBodySibling), /invalid_cwmp_fault_response/);
  const secondFault = valid.replace("</soap:Fault>", "</soap:Fault><soap:Fault><faultcode>soap:Server</faultcode><faultstring>Second fault</faultstring></soap:Fault>");
  assert.throws(() => parseCwmpFaultResponse(secondFault), /invalid_cwmp_fault_response/);
});


test("SOAP Fault parser accepts an equivalent alternate SOAP Header prefix", () => {
  const valid = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><env:Header xmlns:env="http://schemas.xmlsoap.org/soap/envelope/"/><soap:Body><soap:Fault><faultcode>soap:Server</faultcode><faultstring>Temporary failure</faultstring></soap:Fault></soap:Body></soap:Envelope>';
  assert.equal(parseCwmpFaultResponse(valid), true);
  const foreignHeader = valid.replace('xmlns:env="http://schemas.xmlsoap.org/soap/envelope/"', 'xmlns:env="urn:attacker:namespace"');
  assert.throws(() => parseCwmpFaultResponse(foreignHeader), /invalid_cwmp_fault_response/);
});


test("SOAP Fault parser accepts optional faultactor and structured detail fields", () => {
  const valid = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><soap:Fault><faultcode>soap:Server</faultcode><faultstring>Temporary failure</faultstring><faultactor>https://acs.example.test/</faultactor><detail><cwmp:Fault xmlns:cwmp="urn:dslforum-org:cwmp-1-2"><FaultCode>9002</FaultCode><FaultString>Internal error</FaultString></cwmp:Fault></detail></soap:Fault></soap:Body></soap:Envelope>';
  assert.equal(parseCwmpFaultResponse(valid), true);
  const duplicateActor = valid.replace("</faultactor>", "</faultactor><faultactor>https://other.example.test/</faultactor>");
  assert.throws(() => parseCwmpFaultResponse(duplicateActor), /invalid_cwmp_fault_response/);
  const duplicateDetail = valid.replace("</detail>", "</detail><detail/>");
  assert.throws(() => parseCwmpFaultResponse(duplicateDetail), /invalid_cwmp_fault_response/);
  const outOfOrder = valid.replace("<faultactor>", "<detail/><faultactor>").replace("</detail>", "</detail>");
  assert.throws(() => parseCwmpFaultResponse(outOfOrder), /invalid_cwmp_fault_response/);
});

test("SOAP Fault parser normalizes malformed XML comment failures", () => {
  const valid = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><soap:Fault><faultcode>soap:Server</faultcode><faultstring>Temporary failure</faultstring></soap:Fault></soap:Body></soap:Envelope>';
  assert.throws(() => parseCwmpFaultResponse(valid.replace("<soap:Fault>", "<soap:Fault><!-- unterminated")), /invalid_cwmp_fault_response/);
  assert.throws(() => parseCwmpFaultResponse(valid.replace("<soap:Fault>", "<soap:Fault><!-- invalid -- comment -->")), /invalid_cwmp_fault_response/);
  assert.throws(() => parseCwmpFaultResponse(valid.replace("<soap:Fault>", "<soap:Fault><!-- invalid \u0001 -->")), /invalid_cwmp_fault_response/);
});

test("Inform parser preserves malformed XML comment error contract", () => {
  const valid = inform();
  assert.throws(() => parseCwmpInform(valid.replace("<cwmp:Inform>", "<cwmp:Inform><!-- unterminated")), /invalid_cwmp_xml_structure/);
  assert.throws(() => parseCwmpInform(valid.replace("<cwmp:Inform>", "<cwmp:Inform><!-- malformed -- comment -->")), /invalid_cwmp_xml_structure/);
});

test("parameter response parser preserves malformed XML comment error contract", () => {
  const valid = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-0"><soap:Body><cwmp:GetParameterValuesResponse><ParameterList/></cwmp:GetParameterValuesResponse></soap:Body></soap:Envelope>';
  assert.throws(() => parseCwmpParameterValuesResponse(valid.replace("<ParameterList/>", "<ParameterList><!-- unterminated")), /invalid_cwmp_xml_structure/);
  assert.throws(() => parseCwmpParameterValuesResponse(valid.replace("<ParameterList/>", "<ParameterList><!-- malformed -- comment -->")), /invalid_cwmp_xml_structure/);
});


test("CWMP XML comments are rejected inside markup but allowed between elements", () => {
  const valid = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-0"><soap:Body><!-- valid comment --><cwmp:GetParameterValuesResponse><ParameterList/></cwmp:GetParameterValuesResponse></soap:Body></soap:Envelope>';
  assert.deepEqual(parseCwmpParameterValuesResponse(valid), {});
  const commentInAttribute = valid.replace('<soap:Envelope ', '<soap:Envelope note="<!-- hidden -->" ');
  assert.throws(() => parseCwmpParameterValuesResponse(commentInAttribute), /invalid_cwmp_xml_structure/);
  const commentInTag = valid.replace('<soap:Envelope ', '<soap:Envelope <!-- hidden --> ');
  assert.throws(() => parseCwmpParameterValuesResponse(commentInTag), /invalid_cwmp_xml_structure/);
});


test("CWMP parsers resolve XML character references in namespace URIs", () => {
  const escapedInform = inform()
    .replaceAll("http://schemas.xmlsoap.org/soap/envelope/", "http://schemas.xmlsoap.org/soap/envelope&#47;")
    .replaceAll("urn:dslforum-org:cwmp-1-2", "urn:dslforum-org&#58;cwmp-1-2");
  assert.equal(parseCwmpInform(escapedInform).cwmpNamespace, "urn:dslforum-org:cwmp-1-2");

  const parameterResponse = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope&#47;" xmlns:cwmp="urn:dslforum-org&#58;cwmp-1-0"><soap:Body><cwmp:GetParameterValuesResponse><ParameterList/></cwmp:GetParameterValuesResponse></soap:Body></soap:Envelope>';
  assert.deepEqual(parseCwmpParameterValuesResponse(parameterResponse), {});

  const faultResponse = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope&#47;"><soap:Body><soap:Fault><faultcode>soap:Server</faultcode><faultstring>Temporary failure</faultstring></soap:Fault></soap:Body></soap:Envelope>';
  assert.equal(parseCwmpFaultResponse(faultResponse), true);
});


test("CWMP XML parsers reject invalid reserved namespace bindings and duplicate expanded attributes", () => {
  const validInform = inform();
  const invalidDocuments = [
    validInform.replace('<soap:Envelope ', '<soap:Envelope xmlns:xml="urn:attacker:namespace" '),
    validInform.replace('<soap:Envelope ', '<soap:Envelope xmlns:xmlns="urn:attacker:namespace" '),
    validInform.replace('<soap:Envelope ', '<soap:Envelope xmlns="http://www.w3.org/XML/1998/namespace" '),
    validInform.replace('<soap:Envelope ', '<soap:Envelope xmlns:bad="" '),
    validInform.replace('<soap:Envelope ', '<soap:Envelope xmlns:a="urn:duplicate" xmlns:b="urn:duplicate" a:flag="one" b:flag="two" '),
    validInform.replace("<soap:Envelope", "<missing:Envelope").replace("</soap:Envelope>", "</missing:Envelope>")
  ];

  for (const xml of invalidDocuments) {
    assert.throws(() => parseCwmpInform(xml), /invalid_cwmp_xml_structure/);
  }

  const parameterResponse = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:bad="urn:attacker:namespace"><soap:Body><cwmp:GetParameterValuesResponse xmlns:cwmp="urn:dslforum-org:cwmp-1-0" bad:flag="one" xmlns:alias="urn:attacker:namespace" alias:flag="two"><ParameterList/></cwmp:GetParameterValuesResponse></soap:Body></soap:Envelope>';
  assert.throws(() => parseCwmpParameterValuesResponse(parameterResponse), /invalid_cwmp_parameter_values_response/);

  const faultResponse = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:a="urn:duplicate" xmlns:b="urn:duplicate"><soap:Body><soap:Fault a:flag="one" b:flag="two"><faultcode>soap:Server</faultcode><faultstring>Temporary failure</faultstring></soap:Fault></soap:Body></soap:Envelope>';
  assert.throws(() => parseCwmpFaultResponse(faultResponse), /invalid_cwmp_fault_response/);
});


test("CWMP parsers honor namespace prefix shadowing at each element scope", () => {
  const validInform = inform();
  const spoofedInform = validInform
    .replace("<cwmp:Inform>", '<cwmp:Inform xmlns:cwmp="urn:attacker:namespace">');
  assert.throws(() => parseCwmpInform(spoofedInform), /namespace_invalid/);

  const mismatchedHeaderId = validInform.replace(
    '<cwmp:ID soap:mustUnderstand="1">',
    '<cwmp:ID xmlns:cwmp="urn:dslforum-org:cwmp-1-1" soap:mustUnderstand="1">'
  );
  assert.throws(() => parseCwmpInform(mismatchedHeaderId), /cwmp_header_id_or_namespace_invalid/);

  const parameterResponse = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-0"><soap:Body><cwmp:GetParameterValuesResponse xmlns:cwmp="urn:attacker:namespace"><ParameterList/></cwmp:GetParameterValuesResponse></soap:Body></soap:Envelope>';
  assert.throws(() => parseCwmpParameterValuesResponse(parameterResponse), /namespace_invalid/);

  const faultResponse = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><soap:Fault xmlns:soap="urn:attacker:namespace"><faultcode>soap:Server</faultcode><faultstring>Temporary failure</faultstring></soap:Fault></soap:Body></soap:Envelope>';
  assert.throws(() => parseCwmpFaultResponse(faultResponse), /invalid_cwmp_fault_response/);
});


test("CWMP parsers preserve whitespace in XML namespace and SOAP attribute values", () => {
  const validInform = inform();
  const paddedSoapNamespace = validInform.replace(
    'xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"',
    'xmlns:soap=" http://schemas.xmlsoap.org/soap/envelope/"'
  );
  assert.throws(() => parseCwmpInform(paddedSoapNamespace), /invalid_cwmp_envelope/);

  const paddedCwmpNamespace = validInform.replace(
    'xmlns:cwmp="urn:dslforum-org:cwmp-1-2"',
    'xmlns:cwmp="urn:dslforum-org:cwmp-1-2 "'
  );
  assert.throws(() => parseCwmpInform(paddedCwmpNamespace), /namespace_invalid/);

  const paddedMustUnderstand = validInform.replace(
    'soap:mustUnderstand="1"',
    'soap:mustUnderstand=" 1 "'
  );
  assert.throws(() => parseCwmpInform(paddedMustUnderstand), /cwmp_header_id_or_namespace_invalid/);

  const parameterResponse = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/ "><soap:Body><cwmp:GetParameterValuesResponse xmlns:cwmp="urn:dslforum-org:cwmp-1-0"><ParameterList/></cwmp:GetParameterValuesResponse></soap:Body></soap:Envelope>';
  assert.throws(() => parseCwmpParameterValuesResponse(parameterResponse), /invalid_cwmp_parameter_values_response/);

  const faultResponse = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/ "><soap:Body><soap:Fault><faultcode>soap:Server</faultcode><faultstring>Temporary failure</faultstring></soap:Fault></soap:Body></soap:Envelope>';
  assert.throws(() => parseCwmpFaultResponse(faultResponse), /invalid_cwmp_fault_response/);
});


test("CWMP parsers enforce XML case-sensitive protocol element names", () => {
  const validInform = inform();

  assert.throws(
    () => parseCwmpInform(validInform.replace("<soap:Envelope", "<soap:envelope").replace("</soap:Envelope>", "</soap:envelope>")),
    /invalid_cwmp_envelope/
  );
  assert.throws(
    () => parseCwmpInform(validInform.replace("<soap:Body>", "<soap:body>").replace("</soap:Body>", "</soap:body>")),
    /invalid_cwmp_envelope/
  );

  const lowerCaseInform = validInform
    .replace("<cwmp:Inform>", "<cwmp:inform>")
    .replace("</cwmp:Inform>", "</cwmp:inform>");
  assert.equal(parseCwmpInform(lowerCaseInform), null);

  const lowerCaseDeviceId = validInform
    .replace("<DeviceId>", "<deviceId>")
    .replace("</DeviceId>", "</deviceId>");
  assert.throws(() => parseCwmpInform(lowerCaseDeviceId), /cwmp_device_identity_missing/);

  const lowerCaseManufacturer = validInform
    .replace("<Manufacturer>", "<manufacturer>")
    .replace("</Manufacturer>", "</manufacturer>");
  assert.throws(() => parseCwmpInform(lowerCaseManufacturer), /cwmp_device_identity_invalid/);

  const parameterResponse = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-0"><soap:Body><cwmp:getParameterValuesResponse><ParameterList/></cwmp:getParameterValuesResponse></soap:Body></soap:Envelope>';
  assert.throws(() => parseCwmpParameterValuesResponse(parameterResponse), /invalid_cwmp_parameter_values_response/);

  const faultResponse = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><soap:Fault><FaultCode>soap:Server</FaultCode><faultstring>Temporary failure</faultstring></soap:Fault></soap:Body></soap:Envelope>';
  assert.throws(() => parseCwmpFaultResponse(faultResponse), /invalid_cwmp_fault_response/);

  assert.throws(
    () => readCwmpHeaderId(validInform.replace("<soap:Header>", "<soap:header>").replace("</soap:Header>", "</soap:header>")),
    /invalid_cwmp_xml/
  );
});


test("CWMP parsers enforce case-sensitive nested protocol field names", () => {
  const validInform = inform();
  for (const [name, lowerName] of [
    ["Manufacturer", "manufacturer"],
    ["OUI", "oui"],
    ["ProductClass", "productClass"],
    ["SerialNumber", "serialNumber"]
  ]) {
    const xml = validInform
      .replace(`<${name}>`, `<${lowerName}>`)
      .replace(`</${name}>`, `</${lowerName}>`);
    assert.throws(() => parseCwmpInform(xml), /cwmp_device_identity_invalid/);
  }

  const headerIdCase = validInform
    .replace("<cwmp:ID ", "<cwmp:id ")
    .replace("</cwmp:ID>", "</cwmp:id>");
  assert.throws(() => parseCwmpInform(headerIdCase), /cwmp_header_id_or_namespace_invalid/);

  const parameterResponse = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-0"><soap:Body><cwmp:GetParameterValuesResponse><ParameterList><ParameterValueStruct><Name>InternetGatewayDevice.DeviceInfo.ModelName</Name><Value>HG-Example</Value></ParameterValueStruct></ParameterList></cwmp:GetParameterValuesResponse></soap:Body></soap:Envelope>';
  assert.deepEqual(parseCwmpParameterValuesResponse(parameterResponse.replace("<ParameterList>", "<parameterList>").replace("</ParameterList>", "</parameterList>")), {});
  assert.deepEqual(parseCwmpParameterValuesResponse(parameterResponse.replace("<Name>", "<name>").replace("</Name>", "</name>")), {});
  assert.deepEqual(parseCwmpParameterValuesResponse(parameterResponse.replace("<Value>", "<value>").replace("</Value>", "</value>")), {});

  const faultResponse = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><soap:Fault><faultcode>soap:Server</faultcode><faultstring>Temporary failure</faultstring></soap:Fault></soap:Body></soap:Envelope>';
  assert.throws(
    () => parseCwmpFaultResponse(faultResponse.replace("<faultstring>", "<FaultString>").replace("</faultstring>", "</FaultString>")),
    /invalid_cwmp_fault_response/
  );
});

test("XML declaration target is case-sensitive while UTF-8 encoding labels remain case-insensitive", () => {
  const validEncodingCase = inform().replace(
    '<?xml version="1.0"?>',
    '<?xml version="1.0" encoding="uTf-8"?>'
  );
  assert.equal(parseCwmpInform(validEncodingCase).manufacturer, "Example Networks");

  const uppercaseDeclaration = inform().replace("<?xml", "<?XML");
  assert.throws(() => parseCwmpInform(uppercaseDeclaration), /invalid_cwmp_xml_structure/);

  const parameterResponse = '<?xml version="1.0"?><soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-0"><soap:Body><cwmp:GetParameterValuesResponse><ParameterList/></cwmp:GetParameterValuesResponse></soap:Body></soap:Envelope>';
  assert.throws(() => parseCwmpParameterValuesResponse(parameterResponse.replace("<?xml", "<?XML")), /invalid_cwmp_parameter_values_response/);

  const faultResponse = '<?xml version="1.0"?><soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><soap:Fault><faultcode>soap:Server</faultcode><faultstring>Temporary failure</faultstring></soap:Fault></soap:Body></soap:Envelope>';
  assert.throws(() => parseCwmpFaultResponse(faultResponse.replace("<?xml", "<?XML")), /invalid_cwmp_fault_response/);
});


test("CWMP parsers reject uppercase X in hexadecimal XML character references", () => {
  const validInform = inform({ Manufacturer: "Example &#x4E;etworks" });
  assert.equal(parseCwmpInform(validInform).manufacturer, "Example Networks");
  assert.equal(parseCwmpInform(inform({ Manufacturer: "Example &#x4e;etworks" })).manufacturer, "Example Networks");
  assert.throws(
    () => parseCwmpInform(inform({ Manufacturer: "Example &#X4E;etworks" })),
    /unsupported_cwmp_xml_entity/
  );

  const parameterResponse = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-0"><soap:Body><cwmp:GetParameterValuesResponse><ParameterList><ParameterValueStruct><Name>InternetGatewayDevice.DeviceInfo.ModelName</Name><Value>HG&#X2D;Example</Value></ParameterValueStruct></ParameterList></cwmp:GetParameterValuesResponse></soap:Body></soap:Envelope>';
  assert.throws(() => parseCwmpParameterValuesResponse(parameterResponse), /unsupported_cwmp_xml_entity/);

  const faultResponse = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><soap:Fault><faultcode>soap:Server</faultcode><faultstring>Failure &#X3A; retry</faultstring></soap:Fault></soap:Body></soap:Envelope>';
  assert.throws(() => parseCwmpFaultResponse(faultResponse), /invalid_cwmp_fault_response/);
});


test("CWMP XML declaration grammar rejects reordered, duplicated and malformed pseudo-attributes", () => {
  const validInform = inform();
  const validFullDeclaration = validInform.replace(
    '<?xml version="1.0"?>',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
  );
  assert.equal(parseCwmpInform(validFullDeclaration).manufacturer, "Example Networks");

  const malformedDeclarations = [
    '<?xml encoding="UTF-8" version="1.0"?>',
    '<?xml version="1.0" version="1.0"?>',
    '<?xml version="1.0" encoding="UTF-8" encoding="UTF-8"?>',
    '<?xml version="1.0" standalone="yes" encoding="UTF-8"?>',
    '<?xml version="1.0" standalone="TRUE"?>',
    '<?xml version=1.0?>',
    '<?xml version="1.1"?>',
    '<?xml version="1.0" extra="value"?>'
  ];

  for (const declaration of malformedDeclarations) {
    const xml = validInform.replace('<?xml version="1.0"?>', declaration);
    assert.throws(() => parseCwmpInform(xml), /invalid_cwmp_xml_structure/, declaration);
  }

  const misplacedDeclaration = validInform.replace('<?xml version="1.0"?>', ' <?xml version="1.0"?>');
  assert.throws(() => parseCwmpInform(misplacedDeclaration), /invalid_cwmp_xml_structure/);

  const duplicateDeclaration = validInform.replace(
    '<?xml version="1.0"?>',
    '<?xml version="1.0"?><?xml version="1.0"?>'
  );
  assert.throws(() => parseCwmpInform(duplicateDeclaration), /invalid_cwmp_xml_structure/);

  const parameterResponse = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-0"><soap:Body><cwmp:GetParameterValuesResponse><ParameterList/></cwmp:GetParameterValuesResponse></soap:Body></soap:Envelope>';
  assert.deepEqual(parseCwmpParameterValuesResponse(parameterResponse), {});
  assert.throws(
    () => parseCwmpParameterValuesResponse(parameterResponse.replace('standalone="yes"', 'standalone="TRUE"')),
    /invalid_cwmp_parameter_values_response/
  );

  const faultResponse = '<?xml version="1.0"?><soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><soap:Fault><faultcode>soap:Server</faultcode><faultstring>Temporary failure</faultstring></soap:Fault></soap:Body></soap:Envelope>';
  assert.throws(
    () => parseCwmpFaultResponse(faultResponse.replace('<?xml version="1.0"?>', '<?xml version="1.0" version="1.0"?>')),
    /invalid_cwmp_fault_response/
  );
});


test("CWMP parsers reject malformed XML qualified names", () => {
  const validInform = inform();
  const malformedNames = [
    ["<cwmp:Inform>", "<cwmp::Inform>"],
    ["<cwmp:Inform>", "<:Inform>"],
    ["<cwmp:Inform>", "<cwmp:Inform:Extra>"],
    ["<DeviceId>", "<Device:Id>"],
    ["<Manufacturer>", "<Manufacturer:>"]
  ];

  for (const [validName, malformedName] of malformedNames) {
    const closingName = validName.replace("<", "</");
    const malformedClosing = malformedName.replace("<", "</");
    const xml = validInform
      .replace(validName, malformedName)
      .replace(closingName, malformedClosing);
    assert.throws(() => parseCwmpInform(xml), /invalid_cwmp_xml_structure/, malformedName);
  }

  const malformedAttributeNames = [
    ' bad::attribute="value"',
    ' :attribute="value"',
    ' attribute:="value"',
    ' attribute:extra:part="value"'
  ];

  for (const attribute of malformedAttributeNames) {
    const xml = validInform.replace("<soap:Envelope", `<soap:Envelope${attribute}`);
    assert.throws(() => parseCwmpInform(xml), /invalid_cwmp_xml_structure/, attribute);
  }

  const parameterResponse = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-0"><soap:Body><cwmp:GetParameterValuesResponse><ParameterList><ParameterValueStruct><Name>InternetGatewayDevice.DeviceInfo.ModelName</Name><Value>HG-Example</Value></ParameterValueStruct></ParameterList></cwmp:GetParameterValuesResponse></soap:Body></soap:Envelope>';
  assert.throws(
    () => parseCwmpParameterValuesResponse(parameterResponse.replace("<Name>", "<Name:>")),
    /invalid_cwmp_parameter_values_response/
  );

  const faultResponse = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><soap:Fault><faultcode>soap:Server</faultcode><faultstring>Temporary failure</faultstring></soap:Fault></soap:Body></soap:Envelope>';
  assert.throws(
    () => parseCwmpFaultResponse(faultResponse.replace("<faultstring>", "<fault:string>")),
    /invalid_cwmp_fault_response/
  );
});


test("CWMP XML parser enforces nesting-depth and total-element limits", () => {
  const valid = inform();
  const nestedAtLimit = "<Extension>".repeat(62) + "</Extension>".repeat(62);
  const withinDepthLimit = valid.replace("</cwmp:Inform></soap:Body>", "</cwmp:Inform>" + nestedAtLimit + "</soap:Body>");
  assert.equal(parseCwmpInform(withinDepthLimit).manufacturer, "Example Networks");

  const overDepthLimit = "<Extension>".repeat(63) + "</Extension>".repeat(63);
  const excessiveDepth = valid.replace("</cwmp:Inform></soap:Body>", "</cwmp:Inform>" + overDepthLimit + "</soap:Body>");
  assert.throws(() => parseCwmpInform(excessiveDepth), /invalid_cwmp_xml_structure/);

  const openingElements = valid.match(/<(?![!?/])[^>]+>/g) || [];
  const atElementLimit = valid.replace("</cwmp:Inform></soap:Body>", "</cwmp:Inform>" + "<Extension/>".repeat(4096 - openingElements.length) + "</soap:Body>");
  assert.equal(parseCwmpInform(atElementLimit).manufacturer, "Example Networks");

  const overElementLimit = valid.replace("</cwmp:Inform></soap:Body>", "</cwmp:Inform>" + "<Extension/>".repeat(4097 - openingElements.length) + "</soap:Body>");
  assert.throws(() => parseCwmpInform(overElementLimit), /invalid_cwmp_xml_structure/);
});

test("CWMP parsers reject DTDs and entity declarations", () => {
  const validInform = inform();
  const forbiddenInformMarkup = [
    '<!DOCTYPE soap:Envelope>',
    '<!DOCTYPE soap:Envelope [<!ENTITY injected "attacker">]>',
    '<!ENTITY injected "attacker">'
  ];

  for (const markup of forbiddenInformMarkup) {
    const xml = validInform.replace("<soap:Envelope", `${markup}<soap:Envelope`);
    assert.throws(() => parseCwmpInform(xml), /unsupported_cwmp_xml_declaration/, markup);
  }

  const parameterResponse = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-0"><soap:Body><cwmp:GetParameterValuesResponse><ParameterList/></cwmp:GetParameterValuesResponse></soap:Body></soap:Envelope>';
  for (const markup of forbiddenInformMarkup) {
    const xml = parameterResponse.replace("<soap:Envelope", `${markup}<soap:Envelope`);
    assert.throws(() => parseCwmpParameterValuesResponse(xml), /unsupported_cwmp_xml_declaration/, markup);
  }

  const faultResponse = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><soap:Fault><faultcode>soap:Server</faultcode><faultstring>Temporary failure</faultstring></soap:Fault></soap:Body></soap:Envelope>';
  for (const markup of forbiddenInformMarkup) {
    const xml = faultResponse.replace("<soap:Envelope", `${markup}<soap:Envelope`);
    assert.throws(() => parseCwmpFaultResponse(xml), /unsupported_cwmp_xml_declaration/, markup);
  }
});


test("TR-181 host RPC requests remain read-only and bounded", () => {
  const count = buildGetParameterValuesRequest("rpc-hosts-12345678", "urn:dslforum-org:cwmp-1-0", "device2", "hosts_count");
  assert.match(count, /Device.Hosts.HostNumberOfEntries/);
  assert.doesNotMatch(count, /Host\\.1\\./);
  const hosts = buildGetParameterValuesRequest("rpc-hosts-12345678", "urn:dslforum-org:cwmp-1-0", "device2", "hosts", 2);
  assert.match(hosts, /Device.Hosts.Host.1.MACAddress/);
  assert.match(hosts, /Device.Hosts.Host.2.InterfaceType/);
  assert.match(hosts, /xsd:string\[11\]/);
  assert.doesNotMatch(hosts, /SetParameterValues|AddObject|DeleteObject|Password|Secret/);
  const igdCount = buildGetParameterValuesRequest("rpc-hosts-12345678", "urn:dslforum-org:cwmp-1-0", "igd", "hosts_count");
  assert.match(igdCount, /InternetGatewayDevice\.LANDevice\.1\.Hosts\.HostNumberOfEntries/);
  assert.throws(() => buildGetParameterValuesRequest("rpc-hosts-12345678", "urn:dslforum-org:cwmp-1-0", "device2", "hosts", 65), /invalid_cwmp_request_header/);
});

test("TR-181 host response parser returns only bounded Device.Hosts read-only paths", () => {
  const xml = `<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-0"><soap:Body><cwmp:GetParameterValuesResponse><ParameterList>
    <ParameterValueStruct><Name>Device.Hosts.HostNumberOfEntries</Name><Value>2</Value></ParameterValueStruct>
    <ParameterValueStruct><Name>Device.Hosts.Host.1.HostName</Name><Value>laptop</Value></ParameterValueStruct>
    <ParameterValueStruct><Name>Device.Hosts.Host.1.IPAddress</Name><Value>192.168.1.10</Value></ParameterValueStruct>
    <ParameterValueStruct><Name>Device.Hosts.Host.1.MACAddress</Name><Value>aa:bb:cc:dd:ee:01</Value></ParameterValueStruct>
    <ParameterValueStruct><Name>Device.Hosts.Host.1.Active</Name><Value>true</Value></ParameterValueStruct>
    <ParameterValueStruct><Name>Device.Hosts.Host.1.InterfaceType</Name><Value>WiFi</Value></ParameterValueStruct>
    <ParameterValueStruct><Name>Device.Hosts.Host.2.IPAddress</Name><Value>192.168.1.11</Value></ParameterValueStruct>
    <ParameterValueStruct><Name>Device.Hosts.Host.2.MACAddress</Name><Value>aa:bb:cc:dd:ee:02</Value></ParameterValueStruct>
    <ParameterValueStruct><Name>Device.Hosts.Host.65.MACAddress</Name><Value>aa:bb:cc:dd:ee:65</Value></ParameterValueStruct>
    <ParameterValueStruct><Name>Device.Users.User.1.Password</Name><Value>do-not-return</Value></ParameterValueStruct>
  </ParameterList></cwmp:GetParameterValuesResponse></soap:Body></soap:Envelope>`;
  const result = parseCwmpParameterValuesResponse(xml, "hosts");
  assert.equal(result["Device.Hosts.HostNumberOfEntries"], "2");
  assert.equal(result["Device.Hosts.Host.1.HostName"], "laptop");
  assert.equal(result["Device.Hosts.Host.2.IPAddress"], "192.168.1.11");
  assert.equal(Object.keys(result).some((key) => key.includes("Host.65.")), false);
  assert.equal(Object.keys(result).some((key) => key.includes("Password")), false);
  assert.throws(() => parseCwmpParameterValuesResponse(xml, "unknown"), /invalid_cwmp_parameter_mode/);
});


test("TR-181 host-count parser accepts only the bounded count field", () => {
  const xml = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-0"><soap:Body><cwmp:GetParameterValuesResponse><ParameterList><ParameterValueStruct><Name>Device.Hosts.HostNumberOfEntries</Name><Value>64</Value></ParameterValueStruct><ParameterValueStruct><Name>Device.Hosts.Host.1.MACAddress</Name><Value>aa:bb:cc:dd:ee:01</Value></ParameterValueStruct><ParameterValueStruct><Name>Device.Users.User.1.Password</Name><Value>secret</Value></ParameterValueStruct></ParameterList></cwmp:GetParameterValuesResponse></soap:Body></soap:Envelope>';
  assert.deepEqual(parseCwmpParameterValuesResponse(xml, "hosts_count"), {
    "Device.Hosts.HostNumberOfEntries": "64"
  });
  assert.throws(() => parseCwmpParameterValuesResponse(xml, "unknown"), /invalid_cwmp_parameter_mode/);
});


test("TR-098 IGD host inventory requests only bounded read-only fields on LANDevice.1", () => {
  const count = buildGetParameterValuesRequest("rg-12345678", "urn:dslforum-org:cwmp-1-0", "igd", "hosts_count");
  assert.match(count, /InternetGatewayDevice\.LANDevice\.1\.Hosts\.HostNumberOfEntries/);
  const hosts = buildGetParameterValuesRequest("rg-12345678", "urn:dslforum-org:cwmp-1-0", "igd", "hosts", 2);
  assert.match(hosts, /InternetGatewayDevice\.LANDevice\.1\.Hosts\.Host\.1\.MACAddress/);
  assert.match(hosts, /InternetGatewayDevice\.LANDevice\.1\.Hosts\.Host\.2\.Active/);
  assert.doesNotMatch(hosts, /Password|Secret|Enable|SetParameterValues/);
});


test("TR-098 host-count parser accepts bounded LANDevice count fields", () => {
  const xml = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-0"><soap:Body><cwmp:GetParameterValuesResponse><ParameterList><ParameterValueStruct><Name>InternetGatewayDevice.LANDevice.1.Hosts.HostNumberOfEntries</Name><Value>3</Value></ParameterValueStruct><ParameterValueStruct><Name>InternetGatewayDevice.LANDevice.1.Host.1.MACAddress</Name><Value>aa:bb:cc:dd:ee:01</Value></ParameterValueStruct><ParameterValueStruct><Name>InternetGatewayDevice.LANDevice.2.Hosts.HostNumberOfEntries</Name><Value>99</Value></ParameterValueStruct></ParameterList></cwmp:GetParameterValuesResponse></soap:Body></soap:Envelope>';
  assert.deepEqual(parseCwmpParameterValuesResponse(xml, "hosts_count"), {
    "InternetGatewayDevice.LANDevice.1.Hosts.HostNumberOfEntries": "3",
    "InternetGatewayDevice.LANDevice.2.Hosts.HostNumberOfEntries": "99"
  });
  const unsupported = xml.replaceAll("LANDevice.2", "LANDevice.5");
  assert.deepEqual(parseCwmpParameterValuesResponse(unsupported, "hosts_count"), {
    "InternetGatewayDevice.LANDevice.1.Hosts.HostNumberOfEntries": "3"
  });
});

test("TR-098 host-count query checks four bounded LAN interfaces",()=>{
 const xml=buildGetParameterValuesRequest("valid-id-123","urn:dslforum-org:cwmp-1-0","igd","hosts_count");
 for(let i=1;i<=4;i++)assert.ok(xml.includes("InternetGatewayDevice.LANDevice."+i+".Hosts.HostNumberOfEntries"));
 assert.equal((xml.match(/HostNumberOfEntries/g)||[]).length,4);
});
test("TR-098 host-entry query targets the selected LAN interface",()=>{
 const xml=buildGetParameterValuesRequest("valid-id-123","urn:dslforum-org:cwmp-1-0","igd","hosts",2,3);
 assert.ok(xml.includes("InternetGatewayDevice.LANDevice.3.Hosts.Host.1.MACAddress"));
 assert.equal(xml.includes("LANDevice.1.Hosts.Host.1.MACAddress"),false);
 assert.throws(()=>buildGetParameterValuesRequest("valid-id-123","urn:dslforum-org:cwmp-1-0","igd","hosts",2,5),/invalid_cwmp_request_header/);
});
test("host-count parser accepts bounded TR-098 LAN interfaces 1 through 4",()=>{
 const rows=Array.from({length:4},(_,i)=>'<ParameterValueStruct><Name>InternetGatewayDevice.LANDevice.'+(i+1)+'.Hosts.HostNumberOfEntries</Name><Value>'+i+'</Value></ParameterValueStruct>').join("");
 const xml='<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-0"><soap:Body><cwmp:GetParameterValuesResponse><ParameterList>'+rows+'</ParameterList></cwmp:GetParameterValuesResponse></soap:Body></soap:Envelope>';
 const parsed=parseCwmpParameterValuesResponse(xml,"hosts_count");
 assert.equal(parsed["InternetGatewayDevice.LANDevice.4.Hosts.HostNumberOfEntries"],"3");
});


test("Wi-Fi metadata request paths are bounded and exclude credential material", () => {
  const tr181 = buildTr181WifiMetadataParameterPaths({
    "Device.WiFi.RadioNumberOfEntries": "99",
    "Device.WiFi.SSIDNumberOfEntries": "999",
    "Device.WiFi.AccessPointNumberOfEntries": "999"
  });
  assert.equal(tr181.length, 8 * 4 + 32 * 2 + 32 * 2);
  assert.ok(tr181.includes("Device.WiFi.Radio.1.Channel"));
  assert.ok(tr181.includes("Device.WiFi.Radio.8.OperatingFrequencyBand"));
  assert.ok(tr181.includes("Device.WiFi.SSID.32.Status"));
  assert.ok(tr181.includes("Device.WiFi.AccessPoint.32.Enable"));
  assert.ok(tr181.every((path) => !/(?:Password|Passphrase|PreSharedKey|KeyPassphrase|WEPKey|Secret|Credential)/i.test(path)));
  assert.equal(tr181.some((path) => /\.33\./.test(path)), false);
  const tr098 = buildTr098WifiMetadataParameterPaths({
    "InternetGatewayDevice.LANDevice.1.WLANConfigurationNumberOfEntries": "40"
  });
  assert.equal(tr098.length, 32 * 3);
  assert.ok(tr098.includes("InternetGatewayDevice.LANDevice.1.WLANConfiguration.32.Channel"));
  assert.equal(tr098.some((path) => /(?:Password|Key|PreShared)/i.test(path)), false);
});

test("normalizes only safe TR-181 radio, SSID and access-point operational metadata", () => {
  const normalized=normalizeWifiMetadata({
    "Device.WiFi.Radio.1.Enable":"true","Device.WiFi.Radio.1.Status":"Up","Device.WiFi.Radio.1.Channel":"36","Device.WiFi.Radio.1.OperatingFrequencyBand":"5GHz",
    "Device.WiFi.SSID.1.Enable":"false","Device.WiFi.SSID.1.Status":"Disabled",
    "Device.WiFi.AccessPoint.1.Enable":"true","Device.WiFi.AccessPoint.1.Status":"Up",
    "Device.WiFi.AccessPoint.1.Security.KeyPassphrase":"never persist"
  },"device2");
  assert.deepEqual(normalized.radios,[{index:1,enable:true,status:"Up",channel:36,frequencyBand:"5GHz"}]);
  assert.deepEqual(normalized.ssids,[{index:1,enable:false,status:"Disabled"}]);
  assert.deepEqual(normalized.accessPoints,[{index:1,enable:true,status:"Up"}]);
  assert.equal(JSON.stringify(normalized).includes("never persist"),false);
});
test("normalizes only safe TR-098 WLAN metadata and bounds channel values", () => {
  const normalized=normalizeWifiMetadata({
    "InternetGatewayDevice.LANDevice.1.WLANConfiguration.1.Enable":"1",
    "InternetGatewayDevice.LANDevice.1.WLANConfiguration.1.Status":"Up",
    "InternetGatewayDevice.LANDevice.1.WLANConfiguration.1.Channel":"999"
  },"igd");
  assert.deepEqual(normalized.wlanConfigurations,[{index:1,enable:true,status:"Up",channel:null}]);
});
