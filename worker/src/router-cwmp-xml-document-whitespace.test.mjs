import test from "node:test";
import assert from "node:assert/strict";
import { parseCwmpInform } from "./router-cwmp.mjs";

const body =
  '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-2">' +
  '<soap:Header><cwmp:ID soap:mustUnderstand="1">document-whitespace-123</cwmp:ID></soap:Header>' +
  '<soap:Body><cwmp:Inform><DeviceId><Manufacturer>Example Networks</Manufacturer>' +
  '<OUI>A1B2C3</OUI><ProductClass>HG-Example</ProductClass><SerialNumber>SN-12345</SerialNumber>' +
  '</DeviceId></cwmp:Inform></soap:Body></soap:Envelope>';

test("rejects non-XML Unicode whitespace before the document element", () => {
  assert.throws(() => parseCwmpInform("\u00a0" + body), /invalid_cwmp_xml_structure/);
});

test("rejects vertical tab after the document element", () => {
  assert.throws(() => parseCwmpInform(body + "\u000b"), /invalid_cwmp_xml_(?:structure|character)/);
});

test("accepts only XML whitespace around the document element", () => {
  assert.equal(parseCwmpInform(" \t\r\n" + body + "\n\r\t ").serialNumber, "SN-12345");
});

test("rejects Unicode whitespace in XML declaration separators", () => {
  assert.throws(
    () => parseCwmpInform('<?xml\u00a0version="1.0"?>' + body),
    /invalid_cwmp_xml_structure/
  );
  assert.throws(
    () => parseCwmpInform('<?xml version="1.0"\u00a0?>' + body),
    /invalid_cwmp_xml_structure/
  );
});

test("accepts XML whitespace in XML declaration separators", () => {
  assert.equal(
    parseCwmpInform('<?xml\tversion="1.0"\r\nencoding="UTF-8"\t?>' + body).serialNumber,
    "SN-12345"
  );
});
