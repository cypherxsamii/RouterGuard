import test from "node:test";
import assert from "node:assert/strict";
import { parseCwmpInform } from "./router-cwmp.mjs";

const validInform =
  '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-2">' +
  '<soap:Header><cwmp:ID soap:mustUnderstand="1">xml-whitespace-123</cwmp:ID></soap:Header>' +
  '<soap:Body><cwmp:Inform><DeviceId><Manufacturer>Example Networks</Manufacturer>' +
  '<OUI>A1B2C3</OUI><ProductClass>HG-Example</ProductClass><SerialNumber>SN-12345</SerialNumber>' +
  '</DeviceId></cwmp:Inform></soap:Body></soap:Envelope>';

function assertInvalid(xml) {
  assert.throws(() => parseCwmpInform(xml), /invalid_cwmp_xml_structure/);
}

test("rejects non-XML Unicode whitespace between an element name and attribute", () => {
  assertInvalid(validInform.replace("<soap:Envelope ", "<soap:Envelope\\u00a0"));
});

test("rejects non-XML Unicode whitespace around an attribute equals sign", () => {
  assertInvalid(validInform.replace('soap:mustUnderstand="1"', 'soap:mustUnderstand\\u00a0= "1"'));
});

test("rejects vertical tab as markup whitespace", () => {
  assertInvalid(validInform.replace("<soap:Envelope ", "<soap:Envelope\\u000b"));
});

test("accepts XML whitespace characters in attribute syntax", () => {
  const xml = validInform.replace(
    'xmlns:cwmp="urn:dslforum-org:cwmp-1-2"',
    'xmlns:cwmp\\t=\\r"urn:dslforum-org:cwmp-1-2"'
  );
  assert.equal(parseCwmpInform(xml).serialNumber, "SN-12345");
});
