import test from "node:test";
import assert from "node:assert/strict";
import {inspectHuaweiConfigText} from "../src/huaweiConfigDiagnostic.mjs";

const xml = (attributes) => `<?xml version="1.0"?><InternetGatewayDevice><ManagementServer ${attributes}/></InternetGatewayDevice>`;

test("Huawei config inspection extracts safe CWMP fields without exposing the ACS URL", () => {
  const result = inspectHuaweiConfigText(xml('EnableCWMP="1" PeriodicInformEnable="1" PeriodicInformInterval="43200" URL="https://private.example/acs"'));
  assert.equal(result.cwmp, "enabled");
  assert.equal(result.periodicInform, "enabled");
  assert.equal(result.periodicInformIntervalSeconds, 43200);
  assert.equal(result.acsUrlConfigured, true);
  assert.equal(result.connectionReady, true);
  assert.equal(JSON.stringify(result).includes("private.example"), false);
});

test("disabled CWMP never reports the backup as connection-ready", () => {
  const result = inspectHuaweiConfigText(xml('EnableCWMP="0" PeriodicInformEnable="1" PeriodicInformInterval="600" URL="https://private.example/acs"'));
  assert.equal(result.connectionReady, false);
});

test("disabled Periodic Inform never reports the backup as connection-ready", () => {
  const result = inspectHuaweiConfigText(xml('EnableCWMP="1" PeriodicInformEnable="0" PeriodicInformInterval="600" URL="https://private.example/acs"'));
  assert.equal(result.connectionReady, false);
  assert.ok(result.warnings.some((warning) => warning.includes("Periodic Inform")));
});

test("missing ACS URL or invalid interval never reports the backup as connection-ready", () => {
  const noUrl = inspectHuaweiConfigText(xml('EnableCWMP="1" PeriodicInformEnable="1" PeriodicInformInterval="600" URL=""'));
  const noInterval = inspectHuaweiConfigText(xml('EnableCWMP="1" PeriodicInformEnable="1" URL="https://private.example/acs"'));
  assert.equal(noUrl.connectionReady, false);
  assert.equal(noInterval.connectionReady, false);
});

test("Huawei config inspection handles child elements and empty ACS URL", () => {
  const source = "<InternetGatewayDevice><ManagementServer><EnableCWMP>1</EnableCWMP><PeriodicInformEnable>1</PeriodicInformEnable><PeriodicInformInterval>600</PeriodicInformInterval><URL></URL></ManagementServer></InternetGatewayDevice>";
  const result = inspectHuaweiConfigText(source);
  assert.equal(result.cwmp, "enabled");
  assert.equal(result.periodicInform, "enabled");
  assert.equal(result.periodicInformIntervalSeconds, 600);
  assert.equal(result.acsUrlConfigured, false);
  assert.equal(result.connectionReady, false);
});

test("unsupported XML and entity declarations fail closed", () => {
  assert.throws(() => inspectHuaweiConfigText("<router/>"), /does not look like/);
  assert.throws(() => inspectHuaweiConfigText("<!DOCTYPE x [<!ENTITY a 'x'>]><InternetGatewayDevice/>"), /DTD\\/entity/);
});

test("missing ManagementServer is not treated as ready", () => {
  assert.throws(() => inspectHuaweiConfigText("<InternetGatewayDevice></InternetGatewayDevice>"), /ManagementServer/);
});

test("unknown booleans and invalid intervals remain unknown", () => {
  const result = inspectHuaweiConfigText(xml('EnableCWMP="maybe" PeriodicInformEnable="1" PeriodicInformInterval="-1"'));
  assert.equal(result.cwmp, "unknown");
  assert.equal(result.periodicInformIntervalSeconds, null);
  assert.equal(result.connectionReady, false);
});
