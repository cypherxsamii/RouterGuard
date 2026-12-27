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
  assert.ok(worker.includes('item.protocol === "cwmp_tr069" && item.mode === "device_initiated" && item.state !== "unsupported"'));
});


test("HS8145C5 may offer only a guarded device-initiated CWMP setup candidate", () => {
  const exact = registry.match(/unverifiedReportedModelIntegration\("huawei-hs8145c5"[\s\S]*?\n  },/);
  assert.ok(exact, "exact HS8145C5 integration must exist");
  assert.ok(exact[0].includes('protocol: "cwmp_tr069"'));
  assert.ok(exact[0].includes('state: "candidate"'));
  assert.ok(exact[0].includes('mode: "device_initiated"'));
  assert.ok(exact[0].includes("ACS URL field blank"));
  assert.ok(exact[0].includes("does not establish a live ACS connection"));
  assert.ok(exact[0].includes("Do not overwrite provider-managed ACS settings"));
  assert.ok(exact[0].includes("unverifiedReportedModelIntegration"));
  assert.equal(exact[0].includes('state: "verified"'), false);
  assert.equal(exact[0].includes('verificationStatus: "verified"'), false);
});


test("HS8145C5 callback requirement is enforced by the Worker before credential creation", () => {
  const exact = registry.match(/unverifiedReportedModelIntegration\("huawei-hs8145c5"[\\s\\S]*?\\n  },/);
  assert.ok(exact, "exact HS8145C5 integration must exist");
  assert.ok(registry.includes("requiresConnectionRequestCallback?: boolean;"));
  assert.ok(exact[0].includes("requiresConnectionRequestCallback: true"));
  assert.ok(worker.includes("if (integration.requiresConnectionRequestCallback === true)"));
  assert.ok(worker.includes("ACS-to-CPE Connection Request credentials, which RouterGuard does not support yet"));
  assert.ok(worker.indexOf("if (integration.requiresConnectionRequestCallback === true)") < worker.indexOf("const password = generateCwmpSecret()"));
});
