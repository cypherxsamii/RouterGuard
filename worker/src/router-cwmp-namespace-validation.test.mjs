import test from "node:test";
import assert from "node:assert/strict";
import { parseCwmpInform } from "./router-cwmp.mjs";

const validInform = `<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cwmp="urn:dslforum-org:cwmp-1-2">
  <soap:Header><cwmp:ID soap:mustUnderstand="1">namespace-rules-123</cwmp:ID></soap:Header>
  <soap:Body><cwmp:Inform><DeviceId>
    <Manufacturer>Example Networks</Manufacturer>
    <OUI>A1B2C3</OUI>
    <ProductClass>HG-Example</ProductClass>
    <SerialNumber>SN-12345</SerialNumber>
  </DeviceId></cwmp:Inform></soap:Body>
</soap:Envelope>`;

function withRootAttributes(attributes) {
  return validInform.replace(
    'xmlns:cwmp="urn:dslforum-org:cwmp-1-2"',
    'xmlns:cwmp="urn:dslforum-org:cwmp-1-2" ' + attributes
  );
}

function assertInvalidNamespace(xml) {
  assert.throws(() => parseCwmpInform(xml), /invalid_cwmp_xml_structure/);
}

test("rejects xml prefix bound to an incorrect namespace URI", () => {
  assertInvalidNamespace(withRootAttributes('xmlns:xml="urn:attacker:xml"'));
});

test("rejects the reserved XML namespace URI bound to a non-xml prefix", () => {
  assertInvalidNamespace(withRootAttributes('xmlns:attacker="http://www.w3.org/XML/1998/namespace"'));
});

test("rejects the reserved XMLNS namespace URI as a default namespace", () => {
  assertInvalidNamespace(withRootAttributes('xmlns="http://www.w3.org/2000/xmlns/"'));
});

test("rejects the reserved XMLNS namespace URI bound to a prefixed namespace", () => {
  assertInvalidNamespace(withRootAttributes('xmlns:attacker="http://www.w3.org/2000/xmlns/"'));
});

test("rejects the reserved xmlns prefix declaration", () => {
  assertInvalidNamespace(withRootAttributes('xmlns:xmlns="urn:attacker:xmlns"'));
});

test("rejects namespace prefixes beginning with xml in mixed case", () => {
  assertInvalidNamespace(withRootAttributes('xmlns:Xml="urn:attacker:xml"'));
  assertInvalidNamespace(withRootAttributes('xmlns:XMLcustom="urn:attacker:xml"'));
  assertInvalidNamespace(withRootAttributes('xmlns:xMlExtra="urn:attacker:xml"'));
});

test("rejects empty prefixed namespace bindings", () => {
  assertInvalidNamespace(withRootAttributes('xmlns:empty=""'));
});

test("rejects duplicate expanded attribute names across namespace aliases", () => {
  const xml = withRootAttributes(
    'xmlns:first="urn:example:attributes" xmlns:second="urn:example:attributes" first:flag="one" second:flag="two"'
  );
  assertInvalidNamespace(xml);
});

test("accepts valid reserved xml binding and distinct attributes through namespace aliases", () => {
  const xml = withRootAttributes(
    'xmlns:xml="http://www.w3.org/XML/1998/namespace" ' +
    'xmlns:first="urn:example:attributes" xmlns:second="urn:example:attributes" ' +
    'first:flag="one" second:other="two" xml:lang="en"'
  );
  assert.equal(parseCwmpInform(xml).serialNumber, "SN-12345");
});

test("accepts an empty default namespace undeclaration without weakening prefixed bindings", () => {
  const xml = validInform.replace(
    "<DeviceId>",
    '<DeviceId xmlns="">'
  );
  assert.equal(parseCwmpInform(xml).serialNumber, "SN-12345");
});
