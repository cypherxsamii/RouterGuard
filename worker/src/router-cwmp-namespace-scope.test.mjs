import test from "node:test";
import assert from "node:assert/strict";
import { parseCwmpInform } from "./router-cwmp.mjs";

const validInform = `<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-2" xmlns:dev="urn:example:device">
  <soap:Header><cwmp:ID soap:mustUnderstand="1">namespace-scope-123</cwmp:ID></soap:Header>
  <soap:Body><cwmp:Inform><dev:DeviceId>
    <dev:Manufacturer>Example Networks</dev:Manufacturer>
    <dev:OUI>A1B2C3</dev:OUI>
    <dev:ProductClass>HG-Example</dev:ProductClass>
    <dev:SerialNumber>SN-12345</dev:SerialNumber>
  </dev:DeviceId></cwmp:Inform></soap:Body>
</soap:Envelope>`;

test("rejects an identity child after its inherited prefix is rebound", () => {
  const xml = validInform.replace(
    "<dev:Manufacturer>",
    '<dev:Manufacturer xmlns:dev="urn:attacker:device">'
  );
  assert.throws(() => parseCwmpInform(xml), /cwmp_device_identity_invalid/);
});

test("rejects a SOAP prefix rebound on a nested envelope child", () => {
  const xml = validInform.replace(
    "<soap:Body>",
    '<soap:Body xmlns:soap="urn:attacker:soap">'
  );
  assert.throws(() => parseCwmpInform(xml), /invalid_cwmp_envelope/);
});

test("does not leak a namespace declaration from one sibling into another", () => {
  const xml = validInform.replace(
    "</soap:Header>",
    '<rogue:Injected xmlns:rogue="urn:temporary"/> </soap:Header>'
  ).replace(
    "<soap:Body>",
    "<rogue:Injected/><soap:Body>"
  );
  assert.throws(() => parseCwmpInform(xml), /invalid_cwmp_xml_structure/);
});

test("rejects an identity child moved into a different default namespace", () => {
  const xml = validInform.replace(
    "<dev:Manufacturer>",
    '<Manufacturer xmlns="urn:attacker:default">'
  ).replace(
    "</dev:Manufacturer>",
    "</Manufacturer>"
  );
  assert.throws(() => parseCwmpInform(xml), /cwmp_device_identity_invalid/);
});

test("keeps unprefixed attributes outside the default namespace", () => {
  const xml = validInform.replace(
    '<soap:Envelope xmlns:soap=',
    '<soap:Envelope marker="ordinary-attribute" xmlns="urn:default:namespace" xmlns:soap='
  );
  assert.equal(parseCwmpInform(xml).serialNumber, "SN-12345");
});
