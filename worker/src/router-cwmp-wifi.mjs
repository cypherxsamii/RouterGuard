const MAX_RADIOS = 8;
const MAX_SSIDS = 32;
const MAX_ACCESS_POINTS = 32;
const COUNT_PATHS = {
  radios: "Device.WiFi.RadioNumberOfEntries",
  ssids: "Device.WiFi.SSIDNumberOfEntries",
  accessPoints: "Device.WiFi.AccessPointNumberOfEntries"
};

function readCount(value, maximum) {
  if (typeof value !== "string" || !/^\d{1,5}$/.test(value)) return null;
  const count = Number(value);
  return Number.isSafeInteger(count) && count >= 0 && count <= 65535
    ? { reportedCount: count, boundedCount: Math.min(count, maximum), truncated: count > maximum }
    : null;
}

/** Normalize only standard TR-181 Wi-Fi object counts; never request credentials or keys. */
export function normalizeTr181WifiInventoryCounts(values) {
  if (!values || typeof values !== "object" || Array.isArray(values)) {
    throw new Error("invalid_cwmp_wifi_values");
  }
  const radios = readCount(values[COUNT_PATHS.radios], MAX_RADIOS);
  const ssids = readCount(values[COUNT_PATHS.ssids], MAX_SSIDS);
  const accessPoints = readCount(values[COUNT_PATHS.accessPoints], MAX_ACCESS_POINTS);
  if (!radios && !ssids && !accessPoints) throw new Error("cwmp_wifi_inventory_unsupported");
  return {
    dataModel: "TR-181 Device.WiFi",
    radios,
    ssids,
    accessPoints,
    partial: !radios || !ssids || !accessPoints
  };
}
