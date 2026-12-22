import test from "node:test";
import assert from "node:assert/strict";
import { parseCwmpParameterValuesResponse } from "./router-cwmp.mjs";

const envelope = (body) =>
  "<soap:Envelope xmlns:soap=\"http://schemas.xmlsoap.org/soap/envelope/\"><soap:Body>" + body + "</soap:Body></soap:Envelope>";

const entry = (name, value) =>
  "<ParameterValueStruct><Name>" + name + "</Name><Value>" + value + "</Value></ParameterValueStruct>";

const response = (entries) =>
  envelope("<GetParameterValuesResponse xmlns=\"urn:dslforum-org:cwmp-1-0\"><ParameterList>" + entries +
    "</ParameterList></GetParameterValuesResponse>");

test("rejects XML without a SOAP Envelope", () => {
  assert.throws(
    () => parseCwmpParameterValuesResponse("<GetParameterValuesResponse/>"),
    /invalid_cwmp_parameter_values_response/
  );
});

test("rejects a SOAP Envelope with the wrong response operation", () => {
  assert.throws(
    () => parseCwmpParameterValuesResponse(envelope("<InformResponse/>")),
    /invalid_cwmp_parameter_values_response/
  );
});

test("rejects nested markup inside an allowlisted parameter value", () => {
  const xml = response(entry("Device.DeviceInfo.ModelName", "Model<Injected>Text</Injected>"));
  assert.throws(
    () => parseCwmpParameterValuesResponse(xml),
    /invalid_cwmp_xml_value/
  );
});

test("skips incomplete parameter structs and keeps valid following entries", () => {
  const xml = response(
    "<ParameterValueStruct><Name>Device.DeviceInfo.ModelName</Name></ParameterValueStruct>" +
    entry("Device.DeviceInfo.SoftwareVersion", "2.0")
  );
  assert.deepEqual(
    parseCwmpParameterValuesResponse(xml),
    { softwareVersion: "2.0" }
  );
});

test("rejects a parameter response that exceeds the XML body size limit", () => {
  const oversized = response(entry("Device.DeviceInfo.ModelName", "x".repeat(65536)));
  assert.throws(
    () => parseCwmpParameterValuesResponse(oversized),
    /cwmp_body_too_large/
  );
});

test("rejects a response operation outside the SOAP Body", () => {
  const xml = "<soap:Envelope xmlns:soap=\"http://schemas.xmlsoap.org/soap/envelope/\">" +
    "<GetParameterValuesResponse xmlns=\"urn:dslforum-org:cwmp-1-0\"><ParameterList/></GetParameterValuesResponse>" +
    "<soap:Body/></soap:Envelope>";
  assert.throws(() => parseCwmpParameterValuesResponse(xml), /invalid_cwmp_parameter_values_response/);
});

test("rejects duplicate GetParameterValuesResponse operations in the SOAP Body", () => {
  const xml = envelope("<GetParameterValuesResponse xmlns=\"urn:dslforum-org:cwmp-1-0\"><ParameterList/></GetParameterValuesResponse>" +
    "<GetParameterValuesResponse xmlns=\"urn:dslforum-org:cwmp-1-0\"><ParameterList/></GetParameterValuesResponse>");
  assert.throws(() => parseCwmpParameterValuesResponse(xml), /invalid_cwmp_parameter_values_response/);
});

test("ignores parameter structs outside GetParameterValuesResponse", () => {
  const xml = envelope(
    entry("Device.DeviceInfo.ModelName", "outside") +
    "<GetParameterValuesResponse xmlns=\"urn:dslforum-org:cwmp-1-0\"><ParameterList>" +
    entry("Device.DeviceInfo.ModelName", "inside") +
    "</ParameterList></GetParameterValuesResponse>"
  );
  assert.deepEqual(parseCwmpParameterValuesResponse(xml), { model: "inside" });
});

test("parameter count limit applies only inside GetParameterValuesResponse", () => {
  const outside = Array.from({ length: 101 }, () =>
    entry("Device.DeviceInfo.ModelName", "outside")
  ).join("");
  const xml = envelope(
    outside + "<GetParameterValuesResponse xmlns=\"urn:dslforum-org:cwmp-1-0\"><ParameterList>" +
    entry("Device.DeviceInfo.ModelName", "inside") +
    "</ParameterList></GetParameterValuesResponse>"
  );
  assert.deepEqual(parseCwmpParameterValuesResponse(xml), { model: "inside" });
});
