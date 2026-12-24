import test from "node:test";
import assert from "node:assert/strict";
import { parseCwmpInform } from "./router-cwmp.mjs";

const makeInform = (serialNumber) =>
  '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-2">' +
  '<soap:Header><cwmp:ID soap:mustUnderstand="1">xml-trim-123456</cwmp:ID></soap:Header>' +
  '<soap:Body><cwmp:Inform><DeviceId><Manufacturer> Example Networks </Manufacturer>' +
  '<OUI> A1B2C3 </OUI><ProductClass> HG-Example </ProductClass><SerialNumber>' +
  serialNumber +
  '</SerialNumber></DeviceId></cwmp:Inform></soap:Body></soap:Envelope>';

test("trims only XML whitespace from CWMP text values", () => {
  const parsed = parseCwmpInform(makeInform(" \t\r\nSN-12345\n\t "));
  assert.equal(parsed.serialNumber, "SN-12345");
});

test("preserves non-breaking spaces in CWMP device identity values", () => {
  const parsed = parseCwmpInform(makeInform("\u00a0SN-12345\u00a0"));
  assert.equal(parsed.serialNumber, "\u00a0SN-12345\u00a0");
});
