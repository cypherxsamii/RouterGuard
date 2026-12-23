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
  const xml = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Header><cwmp:ID xmlns:cwmp="urn:dslforum-org:cwmp-1-2" soap:mustUnderstand="1">request&amp;one</cwmp:ID></soap:Header><soap:Body /></soap:Envelope>';
  assert.equal(readCwmpHeaderId(xml), "request&one");
});

test("rejects a SOAP Header hidden inside a nested wrapper", () => {
  const xml = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body><soap:Header><cwmp:ID xmlns:cwmp="urn:dslforum-org:cwmp-1-2">nested-header-123</cwmp:ID></soap:Header></soap:Body></soap:Envelope>';
  assert.throws(() => readCwmpHeaderId(xml), /invalid_cwmp_xml/);
});

test("rejects a CWMP ID hidden inside a nested Header wrapper", () => {
  const xml = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Header><soap:Metadata><cwmp:ID xmlns:cwmp="urn:dslforum-org:cwmp-1-2">nested-id-123</cwmp:ID></soap:Metadata></soap:Header><soap:Body /></soap:Envelope>';
  assert.throws(() => readCwmpHeaderId(xml), /invalid_cwmp_xml/);
});

test("rejects a direct Header ID when another nested ID is present", () => {
  const xml = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Header><cwmp:ID xmlns:cwmp="urn:dslforum-org:cwmp-1-2">direct-id-123</cwmp:ID><soap:Metadata><cwmp:ID xmlns:cwmp="urn:dslforum-org:cwmp-1-2">nested-id-123</cwmp:ID></soap:Metadata></soap:Header><soap:Body /></soap:Envelope>';
  assert.throws(() => readCwmpHeaderId(xml), /invalid_cwmp_xml/);
});

test("rejects a CWMP ID without SOAP mustUnderstand", () => {
  const xml = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Header><cwmp:ID xmlns:cwmp="urn:dslforum-org:cwmp-1-2">request-12345678</cwmp:ID></soap:Header><soap:Body /></soap:Envelope>';
  assert.throws(() => readCwmpHeaderId(xml), /invalid_cwmp_xml/);
});

test("rejects a CWMP ID with mustUnderstand disabled or in a foreign namespace", () => {
  const disabled = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Header><cwmp:ID xmlns:cwmp="urn:dslforum-org:cwmp-1-2" soap:mustUnderstand="0">request-12345678</cwmp:ID></soap:Header><soap:Body /></soap:Envelope>';
  const foreign = '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Header><cwmp:ID xmlns:cwmp="urn:dslforum-org:cwmp-1-2" xmlns:other="urn:example" other:mustUnderstand="1">request-12345678</cwmp:ID></soap:Header><soap:Body /></soap:Envelope>';
  assert.throws(() => readCwmpHeaderId(disabled), /invalid_cwmp_xml/);
  assert.throws(() => readCwmpHeaderId(foreign), /invalid_cwmp_xml/);
});
