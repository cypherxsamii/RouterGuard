import test from "node:test";
import assert from "node:assert/strict";
import { readCwmpHeaderId } from "./router-cwmp.mjs";

test("reads a namespaced CWMP header ID from a SOAP Envelope", () => {
  const xml = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Header><cwmp:ID xmlns:cwmp="urn:dslforum-org:cwmp-1-2" soap:mustUnderstand="1">request-12345678</cwmp:ID></soap:Header><soap:Body /></soap:Envelope>';
  assert.equal(readCwmpHeaderId(xml), "request-12345678");
});

test("rejects a SOAP Envelope when the header ID is absent", () => {
  const xml = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Header /><soap:Body /></soap:Envelope>';
  assert.throws(() => readCwmpHeaderId(xml), /invalid_cwmp_xml/);
});

test("rejects non-string, oversized, and declaration-bearing XML", () => {
  assert.throws(() => readCwmpHeaderId(null), /invalid_cwmp_xml/);
  assert.throws(() => readCwmpHeaderId("x".repeat(65537)), /invalid_cwmp_xml/);
  assert.throws(() => readCwmpHeaderId('<!DOCTYPE Envelope><Envelope />'), /invalid_cwmp_xml/);
});

test("decodes supported XML entities in the header ID", () => {
  const xml = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Header><cwmp:ID xmlns:cwmp="urn:dslforum-org:cwmp-1-2">request&amp;one</cwmp:ID></soap:Header><soap:Body /></soap:Envelope>';
  assert.equal(readCwmpHeaderId(xml), "request&one");
});
