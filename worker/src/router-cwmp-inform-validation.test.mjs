import test from "node:test";
import assert from "node:assert/strict";
import { parseCwmpInform } from "./router-cwmp.mjs";

function inform(identity, headerId = "inform-12345678") {
  return `<?xml version="1.0"?>
  <soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-2">
    <soap:Header><cwmp:ID soap:mustUnderstand="1">${headerId}</cwmp:ID></soap:Header>
    <soap:Body><cwmp:Inform><DeviceId>
      <Manufacturer>${identity.manufacturer}</Manufacturer>
      <OUI>${identity.oui ?? "A1B2C3"}</OUI>
      <ProductClass>${identity.productClass}</ProductClass>
      ${identity.serialNumber === undefined ? "" : `<SerialNumber>${identity.serialNumber}</SerialNumber>`}
    </DeviceId></cwmp:Inform></soap:Body>
  </soap:Envelope>`;
}

const valid = { manufacturer: "Example Networks", productClass: "HG-Example", serialNumber: "SN-12345" };

test("rejects Inform identities with missing required serial number", () => {
  assert.throws(() => parseCwmpInform(inform({ ...valid, serialNumber: undefined })), /device_identity_invalid/);
});

test("rejects Inform identity fields that exceed their individual limits", () => {
  assert.throws(() => parseCwmpInform(inform({ ...valid, manufacturer: "M".repeat(121) })), /device_identity_invalid/);
  assert.throws(() => parseCwmpInform(inform({ ...valid, productClass: "P".repeat(121) })), /device_identity_invalid/);
  assert.throws(() => parseCwmpInform(inform({ ...valid, serialNumber: "S".repeat(161) })), /device_identity_invalid/);
  assert.throws(() => parseCwmpInform(inform({ ...valid, oui: "O".repeat(33) })), /device_identity_invalid/);
});

test("rejects missing, oversized and invalid CWMP header IDs", () => {
  assert.throws(() => parseCwmpInform(inform(valid, "")), /cwmp_header_id_or_namespace_invalid/);
  assert.throws(() => parseCwmpInform(inform(valid, "I".repeat(129))), /cwmp_header_id_or_namespace_invalid/);
});
