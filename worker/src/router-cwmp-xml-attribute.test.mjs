import test from "node:test";
import assert from "node:assert/strict";
import { parseCwmpInform } from "./router-cwmp.mjs";

const validInform = `<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-2">
  <soap:Header><cwmp:ID soap:mustUnderstand="1">attribute-check-123</cwmp:ID></soap:Header>
  <soap:Body><cwmp:Inform><DeviceId>
    <Manufacturer>Example Networks</Manufacturer>
    <OUI>A1B2C3</OUI>
    <ProductClass>HG-Example</ProductClass>
    <SerialNumber>SN-12345</SerialNumber>
  </DeviceId></cwmp:Inform></soap:Body>
</soap:Envelope>`;

test("rejects literal less-than signs in ordinary attribute values", () => {
  const xml = validInform.replace("<soap:Envelope ", '<soap:Envelope marker="left<right" ');
  assert.throws(() => parseCwmpInform(xml), /invalid_cwmp_xml_structure/);
});

test("rejects literal less-than signs in namespace declaration values", () => {
  const xml = validInform.replace(
    'xmlns:cwmp="urn:dslforum-org:cwmp-1-2"',
    'xmlns:cwmp="urn:<dslforum-org:cwmp-1-2"'
  );
  assert.throws(() => parseCwmpInform(xml), /invalid_cwmp_xml_structure/);
});

test("rejects literal less-than signs in SOAP header attribute values", () => {
  const xml = validInform.replace('soap:mustUnderstand="1"', 'soap:mustUnderstand="1<"');
  assert.throws(() => parseCwmpInform(xml), /invalid_cwmp_xml_structure/);
});

test("continues accepting valid quoted attribute values", () => {
  assert.equal(parseCwmpInform(validInform).serialNumber, "SN-12345");
});
