import test from "node:test";
import assert from "node:assert/strict";
import { parseCwmpInform } from "./router-cwmp.mjs";

const validInform = `<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-2">
  <soap:Header><cwmp:ID soap:mustUnderstand="1">inform-structure-123</cwmp:ID></soap:Header>
  <soap:Body><cwmp:Inform><DeviceId>
    <Manufacturer>Example Networks</Manufacturer>
    <OUI>A1B2C3</OUI>
    <ProductClass>HG-Example</ProductClass>
    <SerialNumber>SN-12345</SerialNumber>
  </DeviceId></cwmp:Inform></soap:Body>
</soap:Envelope>`;

test("accepts a structurally balanced Inform SOAP document", () => {
  assert.equal(parseCwmpInform(validInform).serialNumber, "SN-12345");
});

test("rejects an unclosed SOAP envelope", () => {
  assert.throws(() => parseCwmpInform(validInform.replace("</soap:Envelope>", "")), /invalid_cwmp_xml_structure/);
});

test("rejects mismatched nested SOAP tags", () => {
  assert.throws(() => parseCwmpInform(validInform.replace("</soap:Body>", "</soap:Header>")), /invalid_cwmp_xml_structure/);
});

test("rejects stray opening angle brackets in XML text", () => {
  assert.throws(() => parseCwmpInform(validInform.replace("<Manufacturer>", "broken < Manufacturer")), /invalid_cwmp_xml_structure/);
});

test("rejects a SOAP Envelope nested inside a different document root", () => {
  const wrapped = `<wrapper>${validInform}</wrapper>`;
  assert.throws(() => parseCwmpInform(wrapped), /invalid_cwmp_envelope/);
});

test("rejects multiple top-level XML elements", () => {
  assert.throws(() => parseCwmpInform(validInform + "<extra/>"), /invalid_cwmp_xml_structure/);
});

test("rejects a non-Envelope document root", () => {
  const renamed = validInform.replace("soap:Envelope", "soap:Body").replace("</soap:Envelope>", "</soap:Body>");
  assert.throws(() => parseCwmpInform(renamed), /invalid_cwmp_envelope/);
});
