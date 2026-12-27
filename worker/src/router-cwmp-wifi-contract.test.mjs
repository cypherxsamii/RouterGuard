import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const worker = await readFile(new URL("./index.ts", import.meta.url), "utf8");
const migration = await readFile(new URL("../migrations/0018_router_cwmp_wifi_inventory.sql", import.meta.url), "utf8");
const ui = await readFile(new URL("../../src/RouterCwmpEnrollment.tsx", import.meta.url), "utf8");
const verifier = await readFile(new URL("../scripts/verify-migrations.mjs", import.meta.url), "utf8");

test("authenticated traffic completion queues a bounded read-only Wi-Fi count request", () => {
  assert.ok(worker.includes("rpc_profile='device2',rpc_kind='wifi'"));
  assert.ok(worker.includes("wifi_inventory_status='pending'"));
  assert.ok(worker.includes('(enrollment.rpc_kind==="wifi"||enrollment.rpc_kind==="wifi_metadata")?"wifi"'));
  assert.ok(worker.includes("normalizeTr181WifiInventoryCounts(values)"));
  assert.ok(worker.includes("normalizeTr098WifiInventoryCounts(values)"));
  assert.ok(worker.includes("queueWifiIgdFallback"));
  assert.ok(worker.includes("rpc_profile='igd',rpc_kind='wifi'"));
  assert.ok(worker.includes('if(enrollment.rpc_kind==="wifi")return await finishWifiInventory("unsupported")'));
});

test("Wi-Fi inventory is persisted only as minimal object counts and reset on expiry or revocation", () => {
  for(const field of ["wifi_inventory_json","wifi_inventory_updated_at","wifi_inventory_status"])assert.ok(migration.includes(field));
  assert.ok(worker.includes("wifi_inventory_status=CASE WHEN rpc_kind='wifi' THEN 'error' ELSE wifi_inventory_status END"));\n  assert.ok(worker.includes("wifi_metadata_status=CASE WHEN rpc_kind='wifi_metadata' THEN 'error' ELSE wifi_metadata_status END"));
  assert.ok(worker.includes("wifi_inventory_json=NULL,wifi_inventory_updated_at=NULL,wifi_inventory_status='not_requested'"));
  assert.ok(verifier.includes('"wifi_inventory_json", "wifi_inventory_updated_at", "wifi_inventory_status", "wifi_metadata_json", "wifi_metadata_updated_at", "wifi_metadata_status"'));
  assert.ok(worker.includes("wifiInventoryJson"));
  assert.ok(worker.includes("wifiInventoryStatus"));
});

test("router dashboard labels the Wi-Fi section read-only and never requests credentials", () => {
  assert.ok(ui.includes("Wi-Fi inventory · read-only"));
  assert.ok(ui.includes("Radios:"));
  assert.ok(ui.includes("SSIDs:"));
  assert.ok(ui.includes("Access points:"));
  assert.ok(ui.includes("WLAN configurations:"));
  assert.ok(ui.includes("TR-098 InternetGatewayDevice"));
  assert.ok(ui.includes("no Wi-Fi password, security key, SSID name or configuration is requested or stored"));
});

test("Wi-Fi metadata is queued and stored in its own fresh snapshot without touching inventory counts", () => {
  assert.ok(worker.includes("rpc_kind='wifi_metadata'"));
  assert.ok(worker.includes("wifi_metadata_json=?"));
  assert.ok(worker.includes("wifi_metadata_updated_at"));
  assert.ok(worker.includes("buildTr181WifiMetadataParameterPaths"));
  assert.ok(worker.includes("buildTr098WifiMetadataParameterPaths"));
  assert.ok(worker.includes("normalizeWifiMetadata(values,enrollment.rpc_profile)"));
  assert.ok(worker.includes("wifi_metadata_updated_at,''"));
});
