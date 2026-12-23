import test from "node:test";
import assert from "node:assert/strict";
import { assessCwmpEnrollmentEvidence } from "./router-cwmp-evidence.mjs";

const now = Date.parse("2026-12-23T12:00:00.000Z");
const validEnrollment = () => ({
  status: "connected",
  lastInformAt: "2026-12-23T11:59:00.000Z",
  expiresAt: "2026-12-24T12:00:00.000Z",
  manufacturer: "Huawei",
  observedManufacturer: "Huawei",
  productClass: "HG8546M",
  observedProductClass: "HG8546M",
  expectedSerialNumber: "ABC-12345",
  serialNumber: "ABC12345",
  deviceInfoJson: JSON.stringify({
    manufacturer: "Huawei",
    model: "HG8546M",
    hardwareVersion: "180F.A",
    softwareVersion: "V5R020C00S255"
  }),
  deviceInfoUpdatedAt: "2026-12-23T11:59:00.000Z"
});

test("fresh authenticated CWMP evidence requires an exact enrolled serial and remains non-authorizing", () => {
  const result = assessCwmpEnrollmentEvidence(validEnrollment(), now);
  assert.equal(result.channelStatus, "authenticated_fresh");
  assert.equal(result.identityEvidence, "router_reported_identity_authenticated");
  assert.deepEqual(result.reasons, []);
  assert.equal(result.routerOwnership, "not_verified");
  assert.equal(result.routerControlAuthorized, false);
});

test("missing expected serial never acts as a wildcard for a physical router identity", () => {
  const enrollment = validEnrollment();
  delete enrollment.expectedSerialNumber;
  const result = assessCwmpEnrollmentEvidence(enrollment, now);
  assert.equal(result.channelStatus, "not_ready");
  assert.ok(result.reasons.some(reason => reason.includes("does not exactly match the enrolled serial")));
});

test("a different observed serial is rejected even when the CWMP channel is fresh", () => {
  const result = assessCwmpEnrollmentEvidence({
    ...validEnrollment(),
    serialNumber: "DIFFERENT-999"
  }, now);
  assert.equal(result.channelStatus, "not_ready");
  assert.ok(result.reasons.some(reason => reason.includes("does not exactly match the enrolled serial")));
});

test("serial comparison normalizes case and punctuation but not different characters", () => {
  const matching = assessCwmpEnrollmentEvidence({
    ...validEnrollment(),
    expectedSerialNumber: "abc 12345",
    serialNumber: "ABC-12345"
  }, now);
  const mismatch = assessCwmpEnrollmentEvidence({
    ...validEnrollment(),
    expectedSerialNumber: "ABC-12345",
    serialNumber: "ABC-12346"
  }, now);
  assert.equal(matching.channelStatus, "authenticated_fresh");
  assert.equal(mismatch.channelStatus, "not_ready");
});

test("stale, future-dated and expired CWMP evidence is rejected", () => {
  for (const enrollment of [
    { ...validEnrollment(), lastInformAt: "2026-12-23T11:50:00.000Z" },
    { ...validEnrollment(), lastInformAt: "2026-12-23T12:01:00.000Z" },
    { ...validEnrollment(), expiresAt: "2026-12-23T11:59:30.000Z" },
    { ...validEnrollment(), deviceInfoUpdatedAt: "2026-12-23T11:50:00.000Z" }
  ]) {
    assert.equal(assessCwmpEnrollmentEvidence(enrollment, now).channelStatus, "not_ready");
  }
});

test("enrollment expiry cannot precede or equal the authenticated Inform observation", () => {
  // Evaluate before the Inform so both expiry values are still in the future
  // at assessment time; this isolates the observation/expiry ordering rule.
  const assessmentNow = Date.parse("2026-12-23T11:58:00.000Z");
  for (const expiresAt of [
    "2026-12-23T11:58:59.999Z",
    "2026-12-23T11:59:00.000Z"
  ]) {
    const result = assessCwmpEnrollmentEvidence({ ...validEnrollment(), expiresAt }, assessmentNow);
    assert.equal(result.channelStatus, "not_ready");
    assert.ok(result.reasons.some(reason => reason.includes("expiry must be later than")));
  }
});

test("malformed DeviceInfo JSON cannot authenticate enrollment evidence", () => {
  const result = assessCwmpEnrollmentEvidence({
    ...validEnrollment(),
    deviceInfoJson: "{not-json"
  }, now);
  assert.equal(result.channelStatus, "not_ready");
  assert.ok(result.reasons.some(reason => reason.includes("not valid JSON")));
});

test("DeviceInfo evidence must be a plain object with own required fields", () => {
  const complete = JSON.parse(validEnrollment().deviceInfoJson);
  const inherited = Object.create(complete);
  const cases = [
    null,
    [],
    inherited,
    "Huawei",
    42
  ];
  for (const deviceInfoJson of cases) {
    const result = assessCwmpEnrollmentEvidence({
      ...validEnrollment(),
      deviceInfoJson
    }, now);
    assert.equal(result.channelStatus, "not_ready");
    assert.equal(result.deviceInfoComplete, false);
  }
});

test("CWMP evidence timestamps must be non-empty strings", () => {
  for (const field of ["lastInformAt", "expiresAt", "deviceInfoUpdatedAt"]) {
    for (const invalidValue of [null, 0, 123456789, {}, [], ""]) {
      const result = assessCwmpEnrollmentEvidence({
        ...validEnrollment(),
        [field]: invalidValue
      }, now);
      assert.equal(result.channelStatus, "not_ready", field);
    }
  }
});

test("CWMP timestamps require RFC3339 date-time values with explicit timezone", () => {
  for (const invalidValue of [
    "2026-12-23",
    "2026-12-23T11:59:00",
    "yesterday",
    "2026-12-23 11:59:00Z"
  ]) {
    const result = assessCwmpEnrollmentEvidence({
      ...validEnrollment(),
      lastInformAt: invalidValue
    }, now);
    assert.equal(result.channelStatus, "not_ready", invalidValue);
  }
});


test("CWMP DeviceInfo rejects non-plain object instances", () => {
  const complete = JSON.parse(validEnrollment().deviceInfoJson);
  const customPrototype = Object.assign(Object.create({ inherited: true }), complete);
  for (const deviceInfoJson of [new Date(), customPrototype]) {
    const result = assessCwmpEnrollmentEvidence({
      ...validEnrollment(),
      deviceInfoJson
    }, now);
    assert.equal(result.channelStatus, "not_ready");
    assert.equal(result.deviceInfoComplete, false);
  }
});
