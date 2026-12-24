const MAX_HOSTS = 64;
const HOST_FIELDS = ["HostName", "IPAddress", "MACAddress", "Active", "InterfaceType"];

function validIpv4(value) {
  const parts = value.split(".");
  if (parts.length !== 4 || !parts.every((part) => /^(0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255)) return false;
  const [firstOctet, secondOctet, thirdOctet, fourthOctet] = parts.map(Number);
  // Exclude non-forwardable and documentation-only special-purpose ranges.
  const specialUse =
    (firstOctet === 192 && secondOctet === 0 && thirdOctet === 0 && fourthOctet !== 9 && fourthOctet !== 10) ||
    (firstOctet === 192 && secondOctet === 0 && thirdOctet === 2) ||
    (firstOctet === 192 && secondOctet === 88 && thirdOctet === 99) ||
    (firstOctet === 198 && (secondOctet === 18 || secondOctet === 19)) ||
    (firstOctet === 198 && secondOctet === 51 && thirdOctet === 100) ||
    (firstOctet === 203 && secondOctet === 0 && thirdOctet === 113);
  // Private and link-local unicast remain valid for local router inventories.
  return firstOctet > 0 && firstOctet < 224 && firstOctet !== 127 && !specialUse;
}

function validIpAddress(value) {
  if (typeof value !== "string" || value.length > 45 || value !== value.trim()) return false;
  if (validIpv4(value)) return true;
  if (!value.includes(":") || !/^[0-9a-f:]+$/i.test(value)) return false;
  try {
    const hostname = new URL("http://[" + value + "]/").hostname;
    if (!hostname.startsWith("[") || !hostname.endsWith("]")) return false;
    const normalized = hostname.slice(1, -1).toLowerCase();
    // 2001:db8::/32 is documentation space, not an assignable live host range.
    return normalized !== "::" && normalized !== "::1" &&
      !normalized.startsWith("ff") && !normalized.startsWith("2001:db8:");
  } catch {
    return false;
  }
}

function normalizeMac(value) {
  if (typeof value !== "string") return "";
  const compact = value.replace(/[:-]/g, "").toLowerCase();
  if (!/^[0-9a-f]{12}$/.test(compact) || /^0{12}$/.test(compact) || /^f{12}$/.test(compact)) return "";
  // Connected-host identities must be unicast; locally administered unicast MACs remain valid.
  if ((Number.parseInt(compact.slice(0, 2), 16) & 1) !== 0) return "";
  return compact.match(/.{2}/g).join(":");
}

/**
 * Builds a bounded TR-181 Device.Hosts query after HostNumberOfEntries is read.
 * This is a request planner only; callers must still enforce authenticated CWMP,
 * owner authorization, exact-model capability checks and response RPC-ID matching.
 */
export function buildTr181HostParameterPaths(hostCount, limit = MAX_HOSTS, profile = "device2", hostInterfaceIndex = 1) {
  if (!Number.isInteger(hostCount) || hostCount < 0 || hostCount > 65535 ||
      !Number.isInteger(limit) || limit < 1 || limit > MAX_HOSTS || !["device2", "igd"].includes(profile) ||
      !Number.isInteger(hostInterfaceIndex) || hostInterfaceIndex < 1 || hostInterfaceIndex > 4) {
    throw new Error("invalid_cwmp_host_count");
  }
  const count = Math.min(hostCount, limit);
  const root = profile === "igd" ? "InternetGatewayDevice.LANDevice." + hostInterfaceIndex + ".Hosts" : "Device.Hosts";
  const paths = [root + ".HostNumberOfEntries"];
  for (let index = 1; index <= count; index += 1) {
    for (const field of HOST_FIELDS) paths.push(root + ".Host." + index + "." + field);
  }
  return paths;
}

/**
 * Converts already XML-validated TR-181 parameter values into a minimized,
 * bounded inventory. Invalid rows are omitted; no raw parameter values are
 * persisted by this helper.
 */
export function normalizeTr181HostInventory(values, limit = MAX_HOSTS, profile = "device2", hostInterfaceIndex = 1) {
  if (!values || typeof values !== "object" || Array.isArray(values) ||
      !Number.isInteger(limit) || limit < 1 || limit > MAX_HOSTS || !["device2", "igd"].includes(profile) ||
      !Number.isInteger(hostInterfaceIndex) || hostInterfaceIndex < 1 || hostInterfaceIndex > 4) {
    throw new Error("invalid_cwmp_host_values");
  }
  const root = profile === "igd" ? "InternetGatewayDevice.LANDevice." + hostInterfaceIndex + ".Hosts" : "Device.Hosts";
  const countValue = values[root + ".HostNumberOfEntries"];
  if (typeof countValue !== "string" || !/^\d{1,5}$/.test(countValue)) {
    throw new Error("cwmp_host_count_missing");
  }
  const reportedCount = Number(countValue);
  if (reportedCount > 65535) throw new Error("cwmp_host_count_invalid");
  const hosts = [];
  const seenMacs = new Set();
  for (let index = 1; index <= Math.min(reportedCount, limit); index += 1) {
    const prefix = root + ".Host." + index + ".";
    const macAddress = normalizeMac(values[prefix + "MACAddress"]);
    const ipAddress = typeof values[prefix + "IPAddress"] === "string" && validIpAddress(values[prefix + "IPAddress"])
      ? values[prefix + "IPAddress"] : "";
    // MAC identity is sufficient to retain a router-reported device when DHCP/IP
    // details are unavailable; an absent or invalid IP is represented as empty.
    if (!macAddress || seenMacs.has(macAddress)) continue;
    seenMacs.add(macAddress);
    const rawName = values[prefix + "HostName"];
    const hostName = typeof rawName === "string" && rawName.length <= 253 &&
      !/[\u0000-\u001f\u007f]/.test(rawName) ? rawName.trim().slice(0, 120) : "";
    const rawActive = values[prefix + "Active"];
    const active = rawActive === "1" || rawActive === "true" ? true :
      rawActive === "0" || rawActive === "false" ? false : null;
    const rawInterface = values[prefix + "InterfaceType"];
    const interfaceType = typeof rawInterface === "string" &&
      /^[A-Za-z0-9 _.-]{1,40}$/.test(rawInterface) ? rawInterface : "";
    hosts.push({ macAddress, ipAddress, hostName, active, interfaceType });
  }
  return { reportedCount, returnedCount: hosts.length, truncated: reportedCount > limit, hosts, ...(profile === "igd" ? { interfaceIndex: hostInterfaceIndex } : {}) };
}
