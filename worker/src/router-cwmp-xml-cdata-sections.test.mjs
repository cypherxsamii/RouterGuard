import test from "node:test";
import assert from "node:assert/strict";
import { parseCwmpInform } from "./router-cwmp.mjs";

const validInform = `<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-2" xmlns:dev="urn:example:device">
  <soap:Header><cwmp:ID soap:mustUnderstand="1">cdata-section-123</cwmp:ID></soap:Header>
  <soap:Body><cwmp:Inform><dev:DeviceId>
    <dev:Manufacturer>Example Networks</dev:Manufacturer>
    <dev:OUI>A1B2C3</dev:OUI>
    <dev:ProductClass>HG-Example</dev:ProductClass>
    <dev:SerialNumber>SN-12345</dev:SerialNumber>
  </dev:DeviceId></cwmp:Inform></soap:Body>
</soap:Envelope>`;

test("decodes CDATA as literal CWMP character data", () => {
  const xml = validInform.replace(
    "<dev:Manufacturer>Example Networks</dev:Manufacturer>",
    "<dev:Manufacturer><![CDATA[Example <!-- literal --> & <Networks>]]></dev:Manufacturer>"
  );
  assert.equal(parseCwmpInform(xml).manufacturer, "Example <!-- literal --> & <Networks>");
});

test("rejects an unterminated CDATA section", () => {
  const xml = validInform.replace(
    "<dev:Manufacturer>Example Networks</dev:Manufacturer>",
    "<dev:Manufacturer><![CDATA[Example Networks</dev:Manufacturer>"
  );
  assert.throws(() => parseCwmpInform(xml), /invalid_cwmp_xml_structure/);
});

test("rejects CDATA markup inside an XML attribute value", () => {
  const xml = validInform.replace(
    '<soap:Envelope ',
    '<soap:Envelope note="<![CDATA[not allowed]]>" '
  );
  assert.throws(() => parseCwmpInform(xml), /invalid_cwmp_xml_structure/);
});

test("rejects CDATA character data outside the document element", () => {
  const xml = "<![CDATA[outside]]>" + validInform;
  assert.throws(() => parseCwmpInform(xml), /invalid_cwmp_xml_structure/);
});
