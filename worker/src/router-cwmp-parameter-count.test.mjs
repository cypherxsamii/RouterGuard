import test from "node:test";
import assert from "node:assert/strict";
import { parseCwmpParameterValuesResponse } from "./router-cwmp.mjs";

const response = (entries) =>
  "<soap:Envelope xmlns:soap=\"http://schemas.xmlsoap.org/soap/envelope/\"><soap:Body><GetParameterValuesResponse xmlns=\"urn:dslforum-org:cwmp-1-0\"><ParameterList>" +
  entries +
  "</ParameterList></GetParameterValuesResponse></soap:Body></soap:Envelope>";

const entry = (name, value) =>
  "<ParameterValueStruct><Name>" + name + "</Name><Value>" + value + "</Value></ParameterValueStruct>";

test("returns an empty object when a valid response has no parameter entries", () => {
  assert.deepEqual(parseCwmpParameterValuesResponse(response("")), {});
});

test("ignores unknown parameter names without exposing their values", () => {
  const xml = response(
    entry("Device.DeviceInfo.Password", "must-not-be-returned") +
    entry("Device.DeviceInfo.ModelName", "Known-Model")
  );
  assert.deepEqual(parseCwmpParameterValuesResponse(xml), { model: "Known-Model" });
});

test("rejects responses containing more than 100 parameter structs", () => {
  const entries = Array.from({ length: 101 }, (_, index) =>
    entry("Device.DeviceInfo.ModelName", "Model-" + index)
  ).join("");
  assert.throws(
    () => parseCwmpParameterValuesResponse(response(entries)),
    /cwmp_parameter_count_exceeded/
  );
});

test("accepts exactly 100 parameter structs while retaining only allowlisted data", () => {
  const entries = Array.from({ length: 100 }, (_, index) =>
    entry("Device.DeviceInfo.ModelName", "Model-" + index)
  ).join("");
  assert.deepEqual(
    parseCwmpParameterValuesResponse(response(entries)),
    { model: "Model-0" }
  );
});
