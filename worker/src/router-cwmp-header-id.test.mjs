import test from "node:test";
import assert from "node:assert/strict";
import { readCwmpHeaderId } from "./router-cwmp.mjs";

test("reads a namespaced CWMP header ID", () => {
  const xml = '<soap:Envelope><soap:Header><cwmp:ID soap:mustUnderstand="1">request-12345678</cwmp:ID></soap:Header></soap:Envelope>';
  assert.equal(readCwmpHeaderId(xml), "request-12345678");
});

test("returns an empty value when the header ID is absent", () => {
  assert.equal(readCwmpHeaderId("<Envelope><Header /></Envelope>"), "");
});

test("rejects non-string, oversized, and declaration-bearing XML", () => {
  assert.throws(() => readCwmpHeaderId(null), /invalid_cwmp_xml/);
  assert.throws(() => readCwmpHeaderId("x".repeat(65537)), /invalid_cwmp_xml/);
  assert.throws(() => readCwmpHeaderId('<!DOCTYPE Envelope><Envelope />'), /invalid_cwmp_xml/);
});

test("decodes supported XML entities in the header ID", () => {
  const xml = "<Envelope><Header><ID>request&amp;one</ID></Header></Envelope>";
  assert.equal(readCwmpHeaderId(xml), "request&one");
});
