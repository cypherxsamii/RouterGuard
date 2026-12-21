import test from "node:test";
import assert from "node:assert/strict";
import { buildGetParameterValuesRequest, buildInformResponse } from "./router-cwmp.mjs";

test("GetParameterValues request accepts supported CWMP namespaces", () => {
  for (const version of ["0", "1", "2", "3"]) {
    const xml = buildGetParameterValuesRequest("request-12345678", "urn:dslforum-org:cwmp-1-" + version);
    assert.match(xml, new RegExp("cwmp-1-" + version));
    assert.match(xml, /GetParameterValues/);
  }
});

test("GetParameterValues request rejects invalid IDs and unsupported namespaces", () => {
  for (const id of ["", "short", "id with spaces", "id<&>", "x".repeat(129)]) {
    assert.throws(() => buildGetParameterValuesRequest(id, "urn:dslforum-org:cwmp-1-2"), /invalid_cwmp_request_header/);
  }
  for (const namespace of ["", "urn:invalid", "urn:dslforum-org:cwmp-2-0"]) {
    assert.throws(() => buildGetParameterValuesRequest("request-12345678", namespace), /invalid_cwmp_request_header/);
  }
});

test("Inform response escapes XML metacharacters in the response ID", () => {
  const xml = buildInformResponse("response<&>\"'\u0026", "urn:dslforum-org:cwmp-1-2");
  assert.match(xml, /response&lt;&amp;&gt;\"'&amp;/);
  assert.match(xml, /InformResponse/);
});

test("Inform response rejects empty, oversized IDs and unsupported namespaces", () => {
  assert.throws(() => buildInformResponse("", "urn:dslforum-org:cwmp-1-2"), /invalid_cwmp_response_header/);
  assert.throws(() => buildInformResponse("x".repeat(129), "urn:dslforum-org:cwmp-1-2"), /invalid_cwmp_response_header/);
  assert.throws(() => buildInformResponse("response-12345678", "urn:invalid"), /invalid_cwmp_response_header/);
});
