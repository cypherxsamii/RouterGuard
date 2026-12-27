import test from "node:test";
import assert from "node:assert/strict";
import {inspectHuaweiConfigText} from "../src/huaweiConfigDiagnostic.mjs";

const xml = (attributes) => `<?xml version="1.0"?><InternetGatewayDevice><ManagementServer ${attributes}/></InternetGatewayDevice>`;

test("Huawei config inspection extracts only safe CWMP status fields", () => {
  const result = inspectHuaweiConfigText(xml('EnableCWMP="0" PeriodicInformEnable="1" PeriodicInformInterval="43200" URL="https://private.example/acs"'));
  assert.equal(result.cwmp, "disabled");
  assert.equal(result.periodicInform, "enabled");
  assert.equal(result.periodicInformIntervalSeconds, 43200);
  assert.equal(result.acsUrlConfigured, true);
  assert.equal(result.connectionReady, false);
  assert.equal(JSON.stringify(result).includes("private.example"), false);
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
  assert.throws(() => inspectHuaweiConfigText("<!DOCTYPE x [<!ENTITY a 'x'>]><InternetGatewayDevice/>"), /DTD\/entity/);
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
