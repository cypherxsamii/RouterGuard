import test from "node:test";
import assert from "node:assert/strict";
import { parseCwmpInform } from "./router-cwmp.mjs";

const xml = `<?xml version="1.0"?>
<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-2" xmlns:dev="urn:example:device">
  <soap:Header><cwmp:ID>inform-namespace-123</cwmp:ID></soap:Header>
  <soap:Body><cwmp:Inform><dev:DeviceId>
    <dev:Manufacturer>Example Networks</dev:Manufacturer>
    <dev:OUI>A1B2C3</dev:OUI>
    <dev:ProductClass>HG-Example</dev:ProductClass>
    <dev:SerialNumber>SN-12345</dev:SerialNumber>
  </dev:DeviceId></cwmp:Inform></soap:Body>
</soap:Envelope>`;

test("parses device identity fields when each element uses a namespace prefix", () => {
  assert.deepEqual(parseCwmpInform(xml), {
    manufacturer: "Example Networks",
    oui: "A1B2C3",
    productClass: "HG-Example",
    serialNumber: "SN-12345",
    cwmpId: "inform-namespace-123",
    cwmpNamespace: "urn:dslforum-org:cwmp-1-2"
  });
});

test("rejects XML comments instead of accepting declaration-like markup", () => {
  const withComments = xml.replace(
    "<dev:Manufacturer>Example Networks</dev:Manufacturer>",
    "<!-- vendor field --><dev:Manufacturer>Example Networks</dev:Manufacturer>"
  );
  assert.throws(() => parseCwmpInform(withComments), /unsupported_cwmp_xml_declaration/);
});
