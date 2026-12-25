import test from "node:test";
import assert from "node:assert/strict";
import { assessRouterCapability } from "./router-capability-assessment.mjs";

const verifiedIntegration = () => ({
  models: ["HG8546M"],
  verificationStatus: "verified",
  testedHardwareRevisions: ["R1"],
  firmware: {
    status: "verified",
    testedVersions: ["V1.2.3"]
  },
  features: [
    { id: "router_status", state: "available" }
  ]
});

const assess = (integration = verifiedIntegration(), overrides = {}) =>
  assessRouterCapability(
    integration,
    Object.hasOwn(overrides, "model") ? overrides.model : "HG8546M",
    Object.hasOwn(overrides, "featureId") ? overrides.featureId : "router_status",
    Object.hasOwn(overrides, "firmwareVersion") ? overrides.firmwareVersion : "V1.2.3",
    Object.hasOwn(overrides, "hardwareRevision") ? overrides.hardwareRevision : "R1"
  );

test("capability is verified only when exact model, tested firmware, tested hardware and adapter all match", () => {
  const result = assess();
  assert.equal(result.capabilityVerified, true);
  assert.equal(result.exactModel, true);
  assert.equal(result.firmwareVerified, true);
  assert.equal(result.hardwareRevisionVerified, true);
  assert.equal(result.adapterVerified, true);
  assert.equal(result.featureAvailable, true);
  assert.deepEqual(result.reasons, []);
});

test("manufacturer-family wildcard never proves an exact router model", () => {
  const integration = verifiedIntegration();
  integration.models = ["*"];
  const result = assess(integration);
  assert.equal(result.capabilityVerified, false);
  assert.equal(result.wildcardOnly, true);
  assert.match(result.reasons.join(" "), /wildcard/i);
});

test("owner-reported firmware is not accepted as independently tested firmware", () => {
  const integration = verifiedIntegration();
  integration.firmware.status = "unknown";
  integration.firmware.ownerReportedVersions = ["V1.2.3"];
  integration.firmware.testedVersions = [];
  const result = assess(integration);
  assert.equal(result.firmwareVerified, false);
  assert.equal(result.capabilityVerified, false);
  assert.match(result.reasons.join(" "), /independently tested firmware/i);
});

test("owner-reported hardware revision is not accepted as tested hardware", () => {
  const integration = verifiedIntegration();
  integration.hardwareRevisionsReported = ["R1"];
  integration.testedHardwareRevisions = [];
  const result = assess(integration);
  assert.equal(result.hardwareRevisionVerified, false);
  assert.equal(result.capabilityVerified, false);
  assert.match(result.reasons.join(" "), /independently tested hardware/i);
});

test("firmware and hardware comparisons require exact version strings", () => {
  const firmwareMismatch = assess(verifiedIntegration(), { firmwareVersion: "v1.2.3" });
  const hardwareMismatch = assess(verifiedIntegration(), { hardwareRevision: "r1" });
  assert.equal(firmwareMismatch.firmwareVerified, false);
  assert.equal(hardwareMismatch.hardwareRevisionVerified, false);
  assert.equal(firmwareMismatch.capabilityVerified, false);
  assert.equal(hardwareMismatch.capabilityVerified, false);
});

test("unknown or unavailable features cannot be authorized as capabilities", () => {
  const integration = verifiedIntegration();
  integration.features[0].state = "unknown";
  const result = assess(integration);
  assert.equal(result.featureAvailable, false);
  assert.equal(result.capabilityVerified, false);
  assert.match(result.reasons.join(" "), /not marked available/i);
});

test("an unverified adapter cannot pass even when model and versions match", () => {
  const integration = verifiedIntegration();
  integration.verificationStatus = "not_verified";
  const result = assess(integration);
  assert.equal(result.adapterVerified, false);
  assert.equal(result.capabilityVerified, false);
  assert.match(result.reasons.join(" "), /adapter is not verified/i);
});

test("missing authenticated firmware or hardware values fail closed", () => {
  const missingFirmware = assess(verifiedIntegration(), { firmwareVersion: " " });
  const missingHardware = assess(verifiedIntegration(), { hardwareRevision: null });
  assert.equal(missingFirmware.capabilityVerified, false);
  assert.equal(missingHardware.capabilityVerified, false);
  assert.match(missingFirmware.reasons.join(" "), /not been authenticated/i);
  assert.match(missingHardware.reasons.join(" "), /not been authenticated/i);
});
