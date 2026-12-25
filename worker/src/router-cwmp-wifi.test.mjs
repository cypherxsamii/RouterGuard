import test from "node:test";
import assert from "node:assert/strict";
import { normalizeTr098WifiInventoryCounts, normalizeTr181WifiInventoryCounts } from "./router-cwmp-wifi.mjs";

test("normalizes bounded TR-181 Wi-Fi object counts without storing raw values", () => {
  const result = normalizeTr181WifiInventoryCounts({
    "Device.WiFi.RadioNumberOfEntries": "12",
    "Device.WiFi.SSIDNumberOfEntries": "6",
    "Device.WiFi.AccessPointNumberOfEntries": "4"
  });
  assert.equal(result.dataModel, "TR-181 Device.WiFi");
  assert.deepEqual(result.radios, { reportedCount: 12, boundedCount: 8, truncated: true });
  assert.deepEqual(result.ssids, { reportedCount: 6, boundedCount: 6, truncated: false });
  assert.deepEqual(result.accessPoints, { reportedCount: 4, boundedCount: 4, truncated: false });
  assert.equal(result.partial, false);
});

test("preserves partial count support and valid zero-entry inventories", () => {
  const partial = normalizeTr181WifiInventoryCounts({ "Device.WiFi.SSIDNumberOfEntries": "0" });
  assert.equal(partial.ssids?.reportedCount, 0);
  assert.equal(partial.radios, null);
  assert.equal(partial.partial, true);
});

test("rejects snapshots without any valid standard TR-181 Wi-Fi counts", () => {
  assert.throws(() => normalizeTr181WifiInventoryCounts({}), /unsupported/);
  assert.throws(() => normalizeTr181WifiInventoryCounts({ "Device.WiFi.RadioNumberOfEntries": "-1" }), /unsupported/);
  assert.throws(() => normalizeTr181WifiInventoryCounts(null), /invalid/);
});

test("normalizes the legacy TR-098 WLAN configuration count without exposing WLAN credentials", () => {
  const result = normalizeTr098WifiInventoryCounts({
    "InternetGatewayDevice.LANDevice.1.WLANConfigurationNumberOfEntries": "12"
  });
  assert.equal(result.dataModel, "TR-098 InternetGatewayDevice");
  assert.deepEqual(result.wlanConfigurations, { reportedCount: 12, boundedCount: 12, truncated: false });
  assert.equal(result.radios, null);
  assert.throws(() => normalizeTr098WifiInventoryCounts({}), /unsupported/);
});
