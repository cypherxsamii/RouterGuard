const MAX_INTERFACES = 16;
const COUNTERS = ["BytesSent", "BytesReceived", "PacketsSent", "PacketsReceived"];

function readCounter(value) {
  if (typeof value !== "string" || !/^\d{1,20}$/.test(value)) return null;
  try {
    const parsed = BigInt(value);
    return parsed <= 18446744073709551615n ? parsed.toString() : null;
  } catch {
    return null;
  }
}

/**
 * Builds a bounded, read-only TR-181 Ethernet statistics query.
 * This helper does not authenticate to or contact a router. The caller must
 * obtain values through an owner-authorized CWMP session and validate its RPC ID.
 */
export function buildTr181TrafficCounterPaths(interfaceCount, limit = MAX_INTERFACES) {
  if (!Number.isInteger(interfaceCount) || interfaceCount < 0 || interfaceCount > 65535 ||
      !Number.isInteger(limit) || limit < 1 || limit > MAX_INTERFACES) {
    throw new Error("invalid_cwmp_traffic_interface_count");
  }
  const count = Math.min(interfaceCount, limit);
  const paths = ["Device.Ethernet.InterfaceNumberOfEntries"];
  for (let index = 1; index <= count; index += 1) {
    const root = "Device.Ethernet.Interface." + index;
    paths.push(root + ".Name", root + ".Status");
    for (const counter of COUNTERS) paths.push(root + ".Stats." + counter);
  }
  return paths;
}

/**
 * Minimizes router-reported Ethernet statistics. Missing/invalid counters stay
 * null; no rates are inferred from a single cumulative snapshot.
 */
export function normalizeTr181TrafficCounters(values, limit = MAX_INTERFACES) {
  if (!values || typeof values !== "object" || Array.isArray(values) ||
      !Number.isInteger(limit) || limit < 1 || limit > MAX_INTERFACES) {
    throw new Error("invalid_cwmp_traffic_values");
  }
  const countValue = values["Device.Ethernet.InterfaceNumberOfEntries"];
  if (typeof countValue !== "string" || !/^\d{1,5}$/.test(countValue) || Number(countValue) > 65535) {
    throw new Error("cwmp_traffic_interface_count_missing");
  }
  const reportedCount = Number(countValue);
  const interfaces = [];
  for (let index = 1; index <= Math.min(reportedCount, limit); index += 1) {
    const root = "Device.Ethernet.Interface." + index;
    const rawName = values[root + ".Name"];
    const rawStatus = values[root + ".Status"];
    const name = typeof rawName === "string" && rawName.length <= 128 &&
      !/[\u0000-\u001f\u007f]/.test(rawName) ? rawName.trim().slice(0, 80) : "";
    const status = typeof rawStatus === "string" && /^(Up|Down|Unknown|Dormant|NotPresent|LowerLayerDown|Error)$/i.test(rawStatus)
      ? rawStatus : "Unknown";
    const counters = {};
    for (const field of COUNTERS) counters[field[0].toLowerCase() + field.slice(1)] =
      readCounter(values[root + ".Stats." + field]);
    if (name || COUNTERS.some(field => counters[field[0].toLowerCase() + field.slice(1)] !== null)) {
      interfaces.push({ index, name, status, ...counters });
    }
  }
  return {
    reportedCount,
    returnedCount: interfaces.length,
    truncated: reportedCount > limit,
    interfaces
  };
}
