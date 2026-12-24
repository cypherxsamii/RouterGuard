import test from "node:test";
import assert from "node:assert/strict";
import { parseCwmpInform } from "./router-cwmp.mjs";

const validInform = `<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-2" xmlns:dev="urn:example:device">
  <soap:Header><cwmp:ID soap:mustUnderstand="1">cdata-close-123</cwmp:ID></soap:Header>
  <soap:Body><cwmp:Inform><dev:DeviceId>
    <dev:Manufacturer>Example Networks</dev:Manufacturer>
    <dev:OUI>A1B2C3</dev:OUI>
    <dev:ProductClass>HG-Example</dev:ProductClass>
    <dev:SerialNumber>SN-12345</dev:SerialNumber>
  </dev:DeviceId></cwmp:Inform></soap:Body>
</soap:Envelope>`;

test("allows the CDATA terminator sequence inside a valid XML attribute value", () => {
  const xml = validInform.replace(
    '<soap:Envelope ',
    '<soap:Envelope data-note="left]]>right" '
  );
  assert.equal(parseCwmpInform(xml).serialNumber, "SN-12345");
});

test("rejects the CDATA terminator sequence in XML character data", () => {
  const xml = validInform.replace(
    "<dev:Manufacturer>Example Networks</dev:Manufacturer>",
    "<dev:Manufacturer>Example]]>Networks</dev:Manufacturer>"
  );
  assert.throws(() => parseCwmpInform(xml), /invalid_cwmp_xml_structure/);
});
