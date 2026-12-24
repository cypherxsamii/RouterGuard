import test from "node:test";
import assert from "node:assert/strict";
import { parseCwmpParameterValuesResponse } from "./router-cwmp.mjs";

function response(payload) {
  return '<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">' +
    '<soap:Body><GetParameterValuesResponse xmlns="urn:dslforum-org:cwmp-1-0">' +
    '<ParameterList>' + payload + '</ParameterList>' +
    '</GetParameterValuesResponse></soap:Body></soap:Envelope>';
}

function nestedElements(count) {
  return "<x>".repeat(count) + "</x>".repeat(count);
}

test("accepts the maximum supported XML element depth", () => {
  // Four protocol/container elements plus sixty nested extension elements.
  assert.deepEqual(parseCwmpParameterValuesResponse(response(nestedElements(60))), {});
});

test("rejects XML that exceeds the maximum supported element depth", () => {
  assert.throws(
    () => parseCwmpParameterValuesResponse(response(nestedElements(61))),
    /invalid_cwmp_parameter_values_response/
  );
});

test("accepts the maximum supported XML element count", () => {
  // Envelope, Body, response, ParameterList, and 4092 empty extension elements.
  assert.deepEqual(parseCwmpParameterValuesResponse(response("<x/>".repeat(4092))), {});
});

test("rejects XML that exceeds the maximum supported element count", () => {
  assert.throws(
    () => parseCwmpParameterValuesResponse(response("<x/>".repeat(4093))),
    /invalid_cwmp_parameter_values_response/
  );
});
