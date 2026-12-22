import test from "node:test";
import assert from "node:assert/strict";
import { parseCwmpParameterValuesResponse } from "./router-cwmp.mjs";

function response(value) {
  return "<soap:Envelope xmlns:soap=\"http://schemas.xmlsoap.org/soap/envelope/\"><soap:Body><GetParameterValuesResponse xmlns=\"urn:dslforum-org:cwmp-1-0\">" +
    "<ParameterList><ParameterValueStruct><Name>Device.DeviceInfo.ModelName</Name>" +
    "<Value>" + value + "</Value></ParameterValueStruct></ParameterList>" +
    "</GetParameterValuesResponse></soap:Body></soap:Envelope>";
}

test("rejects unsupported named entities in allowlisted values", () => {
  assert.throws(() => parseCwmpParameterValuesResponse(response("&external;")), /unsupported_cwmp_xml_entity/);
});

test("rejects invalid numeric XML character references", () => {
  for (const value of ["&#0;", "&#x1;", "&#xD800;", "&#x110000;"]) {
    assert.throws(() => parseCwmpParameterValuesResponse(response(value)), /invalid_cwmp_xml_character/);
  }
});

test("decodes hexadecimal and decimal numeric character references", () => {
  assert.deepEqual(
    parseCwmpParameterValuesResponse(response("Model&#45;&#x58;")),
    { model: "Model-X" }
  );
});

test("rejects XML declarations before parsing parameter values", () => {
  assert.throws(
    () => parseCwmpParameterValuesResponse("<!DOCTYPE x><Envelope xmlns=\"http://schemas.xmlsoap.org/soap/envelope/\"><GetParameterValuesResponse /></Envelope>"),
    /unsupported_cwmp_xml_declaration/
  );
});
