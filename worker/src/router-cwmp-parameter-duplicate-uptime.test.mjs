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

test("keeps the first value when a read-only parameter is duplicated", () => {
  const xml = response(
    entry("Device.DeviceInfo.ModelName", "FirstModel") +
    entry("Device.DeviceInfo.ModelName", "SecondModel")
  );
  assert.deepEqual(parseCwmpParameterValuesResponse(xml), { model: "FirstModel" });
});

test("ignores non-numeric uptime without discarding other valid information", () => {
  const xml = response(
    entry("Device.DeviceInfo.UpTime", "12 hours") +
    entry("Device.DeviceInfo.SoftwareVersion", "V1.2")
  );
  assert.deepEqual(parseCwmpParameterValuesResponse(xml), { softwareVersion: "V1.2" });
});

test("accepts a bounded numeric uptime value", () => {
  const xml = response(entry("Device.DeviceInfo.UpTime", "86400"));
  assert.deepEqual(parseCwmpParameterValuesResponse(xml), { uptime: "86400" });
});

test("ignores uptime values longer than the supported numeric limit", () => {
  const xml = response(entry("Device.DeviceInfo.UpTime", "1".repeat(13)));
  assert.deepEqual(parseCwmpParameterValuesResponse(xml), {});
});
