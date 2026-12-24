import test from "node:test";
import assert from "node:assert/strict";
import { parseCwmpInform } from "./router-cwmp.mjs";

const body = `<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-2">
  <soap:Header><cwmp:ID soap:mustUnderstand="1">xml-declaration-123</cwmp:ID></soap:Header>
  <soap:Body><cwmp:Inform><DeviceId>
    <Manufacturer>Example Networks</Manufacturer>
    <OUI>A1B2C3</OUI>
    <ProductClass>HG-Example</ProductClass>
    <SerialNumber>SN-12345</SerialNumber>
  </DeviceId></cwmp:Inform></soap:Body>
</soap:Envelope>`;

test("accepts a valid XML 1.0 declaration with UTF-8 and standalone metadata", () => {
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` + body;
  assert.equal(parseCwmpInform(xml).serialNumber, "SN-12345");
});

test("accepts the XML 1.0 declaration with single-quoted version", () => {
  const xml = `<?xml version='1.0'?>` + body;
  assert.equal(parseCwmpInform(xml).serialNumber, "SN-12345");
});

test("rejects a processing instruction other than the XML declaration", () => {
  assert.throws(() => parseCwmpInform(`<?routerguard test?>` + body), /invalid_cwmp_xml_structure/);
});

test("rejects an XML declaration after leading whitespace", () => {
  assert.throws(() => parseCwmpInform(" \n" + `<?xml version="1.0"?>` + body), /invalid_cwmp_xml_structure/);
});

test("rejects an XML declaration after a comment", () => {
  assert.throws(() => parseCwmpInform(`<!-- preface --><?xml version="1.0"?>` + body), /invalid_cwmp_xml_structure/);
});

test("rejects a second XML declaration", () => {
  assert.throws(
    () => parseCwmpInform(`<?xml version="1.0"?>` + `<?xml version="1.0"?>` + body),
    /invalid_cwmp_xml_structure/
  );
});

test("rejects unsupported XML versions and encodings", () => {
  assert.throws(() => parseCwmpInform(`<?xml version="1.1"?>` + body), /invalid_cwmp_xml_structure/);
  assert.throws(() => parseCwmpInform(`<?xml version="1.0" encoding="UTF-16"?>` + body), /invalid_cwmp_xml_structure/);
});

test("rejects invalid declaration attribute ordering and standalone values", () => {
  assert.throws(
    () => parseCwmpInform(`<?xml version="1.0" standalone="yes" encoding="UTF-8"?>` + body),
    /invalid_cwmp_xml_structure/
  );
  assert.throws(
    () => parseCwmpInform(`<?xml version="1.0" standalone="maybe"?>` + body),
    /invalid_cwmp_xml_structure/
  );
});
