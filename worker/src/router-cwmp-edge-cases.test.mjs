import test from "node:test";
import assert from "node:assert/strict";
import { matchesCwmpIdentity, parseCwmpParameterValuesResponse, readCwmpHeaderId } from "./router-cwmp.mjs";

function response(entries) {
  return `<soap:Envelope xmlns:soap=\"http://schemas.xmlsoap.org/soap/envelope/\"><soap:Body><GetParameterValuesResponse xmlns="urn:dslforum-org:cwmp-1-0"><ParameterList>${entries.map(([name, value]) => `<ParameterValueStruct><Name>${name}</Name><Value>${value}</Value></ParameterValueStruct>`).join("")}</ParameterList></GetParameterValuesResponse></soap:Body></soap:Envelope>`;
}

test("rejects duplicate allowlisted fields even when unknown fields are present", () => {
  const xml = response([
    ["InternetGatewayDevice.DeviceInfo.UpTime", "not-a-number"],
    ["InternetGatewayDevice.DeviceInfo.ModelName", "FirstModel"],
    ["InternetGatewayDevice.DeviceInfo.ModelName", "SecondModel"],
    ["InternetGatewayDevice.ManagementServer.Password", "do-not-return"],
  ]);
  assert.throws(() => parseCwmpParameterValuesResponse(xml), /duplicate_cwmp_parameter_value/);
});

test("ignores allowlisted values over the per-value size limit", () => {
  assert.deepEqual(parseCwmpParameterValuesResponse(response([["Device.DeviceInfo.ModelName", "M".repeat(513)]])), {});
});

test("decodes supported numeric XML character references", () => {
  assert.deepEqual(parseCwmpParameterValuesResponse(response([["Device.DeviceInfo.ModelName", "Model&#45;X"]])), { model: "Model-X" });
});

test("allows an unpinned serial but still requires manufacturer and product class", () => {
  const expected = { manufacturer: "Example Networks", productClass: "HG-Example", serialNumber: null };
  assert.equal(matchesCwmpIdentity(expected, { manufacturer: "Example Networks", productClass: "HG-Example", serialNumber: "SN-1" }), true);
  assert.equal(matchesCwmpIdentity(expected, { manufacturer: "Other Vendor", productClass: "HG-Example", serialNumber: "SN-1" }), false);
  assert.equal(matchesCwmpIdentity(expected, { manufacturer: "Example Networks", productClass: "Other", serialNumber: "SN-1" }), false);
});

test("header ID reader rejects oversized or declaration-bearing XML", () => {
  assert.throws(() => readCwmpHeaderId("x".repeat(65537)), /invalid_cwmp_xml/);
  assert.throws(() => readCwmpHeaderId("<!DOCTYPE x><Envelope xmlns=\"http://schemas.xmlsoap.org/soap/envelope/\"><ID>id</ID></Envelope>"), /invalid_cwmp_xml/);
});
