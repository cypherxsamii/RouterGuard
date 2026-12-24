import test from "node:test";
import assert from "node:assert/strict";
import { parseCwmpInform } from "./router-cwmp.mjs";

const informWithSerial = (serial) =>
  '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-2">' +
  '<soap:Header><cwmp:ID soap:mustUnderstand="1">line-ending-123</cwmp:ID></soap:Header>' +
  '<soap:Body><cwmp:Inform><DeviceId><Manufacturer>Example Networks</Manufacturer>' +
  '<OUI>A1B2C3</OUI><ProductClass>HG-Example</ProductClass><SerialNumber>' +
  serial +
  '</SerialNumber></DeviceId></cwmp:Inform></soap:Body></soap:Envelope>';

test("normalizes literal CR and CRLF line endings in XML text to LF", () => {
  assert.equal(parseCwmpInform(informWithSerial("SN\r123")).serialNumber, "SN\n123");
  assert.equal(parseCwmpInform(informWithSerial("SN\r\n123")).serialNumber, "SN\n123");
});

test("preserves carriage return characters introduced by numeric character references", () => {
  assert.equal(parseCwmpInform(informWithSerial("SN&#xD;123")).serialNumber, "SN\r123");
});
