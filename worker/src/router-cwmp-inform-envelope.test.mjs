import test from "node:test";
import assert from "node:assert/strict";
import { parseCwmpInform } from "./router-cwmp.mjs";

const identity = `
<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-2">
  <soap:Header><cwmp:ID>inform-envelope-123</cwmp:ID></soap:Header>
  <soap:Body><cwmp:Inform><DeviceId>
    <Manufacturer>Example Networks</Manufacturer>
    <OUI>A1B2C3</OUI>
    <ProductClass>HG-Example</ProductClass>
    <SerialNumber>SN-12345</SerialNumber>
  </DeviceId></cwmp:Inform></soap:Body>
</soap:Envelope>`;

test("rejects Inform payloads without a SOAP Envelope", () => {
  assert.throws(
    () => parseCwmpInform("<cwmp:Inform xmlns:cwmp=\"urn:dslforum-org:cwmp-1-2\"></cwmp:Inform>"),
    /invalid_cwmp_envelope/
  );
});

test("returns null for a valid SOAP Envelope containing no Inform operation", () => {
  const emptyOperation = `
    <soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">
      <soap:Body><soap:Fault /></soap:Body>
    </soap:Envelope>`;
  assert.equal(parseCwmpInform(emptyOperation), null);
});

test("rejects Inform payloads beyond the XML body size limit", () => {
  assert.throws(() => parseCwmpInform(identity + " ".repeat(65536)), /cwmp_body_too_large/);
});
