import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const ui = await readFile(new URL("../src/RouterCwmpEnrollment.tsx", import.meta.url), "utf8");
const registry = await readFile(new URL("../worker/src/router-integrations.ts", import.meta.url), "utf8");
const worker = await readFile(new URL("../worker/src/index.ts", import.meta.url), "utf8");

test("CWMP enrollment resolves exact registered router models from the server registry", () => {
  assert.ok(ui.includes("fetch(API_BASE+'/api/router-integrations'"));
  assert.ok(ui.includes("item.manufacturer.trim().toLowerCase()===manufacturer.trim().toLowerCase()"));
  assert.ok(ui.includes("candidate!=='*'"));
  assert.ok(ui.includes("candidate.trim().toLowerCase()===model.trim().toLowerCase()"));
});

test("CWMP enrollment accepts only device-initiated registered CWMP channels", () => {
  assert.ok(ui.includes("channel.protocol==='cwmp_tr069'"));
  assert.ok(ui.includes("channel.mode==='device_initiated'"));
  assert.ok(ui.includes("channel.state!=='unsupported'"));
  assert.ok(ui.includes("integrationId:cwmpIntegrationId"));
  assert.equal(ui.includes("integrationId:'huawei-hg8546m'"), false);
});

test("unverified vendor-family placeholders cannot enable CWMP enrollment", () => {
  assert.ok(registry.includes("managementChannels: []"));
  assert.ok(registry.includes("verificationStatus: \"not_verified\""));
  assert.ok(registry.includes('models: ["*"]'));
  assert.ok(worker.includes('const channel = integration?.managementChannels?.find'));
  assert.ok(worker.includes('channel.protocol === "cwmp_tr069" && channel.mode === "device_initiated" && channel.state !== "unsupported"'));
});
