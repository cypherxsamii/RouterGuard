import test from "node:test";
import assert from "node:assert/strict";
import { assessCwmpEnrollmentEvidence } from "./router-cwmp-evidence.mjs";

const now = Date.parse("2026-12-23T12:00:00.000Z");
const enrollment = (deviceInfoJson) => ({
  status: "connected",
  lastInformAt: "2026-12-23T11:59:00.000Z",
  expiresAt: "2026-12-24T12:00:00.000Z",
  manufacturer: "Huawei",
  observedManufacturer: "Huawei",
  productClass: "HG8546M",
  observedProductClass: "HG8546M",
  expectedSerialNumber: "ABC-12345",
  serialNumber: "ABC12345",
  deviceInfoJson,
  deviceInfoUpdatedAt: "2026-12-23T11:59:00.000Z"
});

test("CWMP DeviceInfo JSON must contain a complete object, not null or a scalar", () => {
  for (const deviceInfoJson of ["null", '"Huawei"', "42", "true"]) {
    const result = assessCwmpEnrollmentEvidence(enrollment(deviceInfoJson), now);
    assert.equal(result.channelStatus, "not_ready", String(deviceInfoJson));
    assert.equal(result.deviceInfoComplete, false, String(deviceInfoJson));
  }
});

test("CWMP DeviceInfo arrays cannot satisfy the required identity object", () => {
  const result = assessCwmpEnrollmentEvidence(enrollment(
    '[{"manufacturer":"Huawei","model":"HG8546M","hardwareVersion":"180F.A","softwareVersion":"V5R020C00S255"}]'
  ), now);
  assert.equal(result.channelStatus, "not_ready");
  assert.equal(result.deviceInfoComplete, false);
  assert.ok(result.reasons.some(reason => reason.includes("details are not all available")));
});

test("CWMP DeviceInfo requires all four non-empty identity fields", () => {
  const partial = {
    manufacturer: "Huawei",
    model: "HG8546M",
    hardwareVersion: "180F.A"
  };
  const result = assessCwmpEnrollmentEvidence(enrollment(JSON.stringify(partial)), now);
  assert.equal(result.channelStatus, "not_ready");
  assert.equal(result.deviceInfoComplete, false);
});
