import test from "node:test";
import assert from "node:assert/strict";
import { parseCwmpInform } from "./router-cwmp.mjs";

const validInform = `<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-2" xmlns:dev="urn:example:device">
  <soap:Header><cwmp:ID soap:mustUnderstand="1">attribute-space-123</cwmp:ID></soap:Header>
  <soap:Body><cwmp:Inform><dev:DeviceId>
    <dev:Manufacturer>Example Networks</dev:Manufacturer>
    <dev:OUI>A1B2C3</dev:OUI>
    <dev:ProductClass>HG-Example</dev:ProductClass>
    <dev:SerialNumber>SN-12345</dev:SerialNumber>
  </dev:DeviceId></cwmp:Inform></soap:Body>
</soap:Envelope>`;

test("normalizes literal tabs and line breaks in namespace attribute values", () => {
  const xml = validInform.replace(
    "http://schemas.xmlsoap.org/soap/envelope/",
    "http://schemas.xmlsoap.org/soap/\nenvelope/"
  );
  assert.throws(() => parseCwmpInform(xml), /invalid_cwmp_envelope/);
});

test("preserves whitespace introduced by numeric references in namespace attributes", () => {
  const xml = validInform.replace(
    "http://schemas.xmlsoap.org/soap/envelope/",
    "http://schemas.xmlsoap.org/soap/&#x9;envelope/"
  );
  assert.throws(() => parseCwmpInform(xml), /invalid_cwmp_envelope/);
});

test("continues accepting ordinary namespace declarations and SOAP attributes", () => {
  assert.equal(parseCwmpInform(validInform).serialNumber, "SN-12345");
});
