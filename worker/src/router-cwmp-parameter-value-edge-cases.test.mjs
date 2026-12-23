import test from "node:test";
import assert from "node:assert/strict";
import { parseCwmpParameterValuesResponse } from "./router-cwmp.mjs";

const response = (entries) =>
  "<soap:Envelope xmlns:soap=\"http://schemas.xmlsoap.org/soap/envelope/\"><soap:Body><GetParameterValuesResponse xmlns=\"urn:dslforum-org:cwmp-1-0\"><ParameterList>" +
  entries +
  "</ParameterList></GetParameterValuesResponse></soap:Body></soap:Envelope>";

const entry = (name, value) =>
  "<ParameterValueStruct><Name>" + name + "</Name><Value>" + value + "</Value></ParameterValueStruct>";

test("parses allowlisted TR-181 device information fields", () => {
  const xml = response([
    entry("Device.DeviceInfo.Manufacturer", "Example Networks"),
    entry("Device.DeviceInfo.ModelName", "HG-Example"),
    entry("Device.DeviceInfo.HardwareVersion", "rev-2"),
    entry("Device.DeviceInfo.SoftwareVersion", "1.2.3"),
    entry("Device.DeviceInfo.UpTime", "86400")
  ].join(""));
  assert.deepEqual(parseCwmpParameterValuesResponse(xml), {
    manufacturer: "Example Networks",
    model: "HG-Example",
    hardwareVersion: "rev-2",
    softwareVersion: "1.2.3",
    uptime: "86400"
  });
});

test("rejects duplicate allowlisted fields rather than selecting the first value", () => {
  const xml = response(
    entry("InternetGatewayDevice.DeviceInfo.ModelName", "First") +
    entry("InternetGatewayDevice.DeviceInfo.ModelName", "Second")
  );
  assert.throws(() => parseCwmpParameterValuesResponse(xml), /duplicate_cwmp_parameter_value/);
});

test("omits invalid uptime values and oversized field values", () => {
  const xml = response(
    entry("Device.DeviceInfo.UpTime", "12 hours") +
    entry("Device.DeviceInfo.SoftwareVersion", "v".repeat(513))
  );
  assert.deepEqual(parseCwmpParameterValuesResponse(xml), {});
});

test("decodes supported XML entities in allowlisted values", () => {
  const xml = response(entry("Device.DeviceInfo.Manufacturer", "Example &amp; Co"));
  assert.deepEqual(parseCwmpParameterValuesResponse(xml), { manufacturer: "Example & Co" });
});
