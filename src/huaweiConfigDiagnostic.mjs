const MAX_CONFIG_BYTES = 5 * 1024 * 1024;

function decodeXmlAttribute(value) {
  return value.replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}

function readAttribute(tag, name) {
  const match = tag.match(new RegExp("(?:^|\\\\s)" + name + "\\\\s*=\\\\s*(['\\\\\\\"])(.*?)\\\\1", "i"));
  return match ? decodeXmlAttribute(match[2]).trim() : null;
}

function readElement(xml, name) {
  const match = xml.match(new RegExp("<" + name + "(?:\\\\s[^>]*)?>([\\\\s\\\\S]*?)<\\\\/" + name + "\\\\s*>", "i"));
  return match ? match[1].replace(/<[^>]*>/g, "").trim() : null;
}

function normalizeBoolean(value) {
  if (value === null) return "unknown";
  if (/^(1|true|yes)$/i.test(value)) return "enabled";
  if (/^(0|false|no)$/i.test(value)) return "disabled";
  return "unknown";
}

export function inspectHuaweiConfigText(input) {
  if (typeof input !== "string" || !input.trim()) throw new Error("The selected file is empty.");
  if (new TextEncoder().encode(input).byteLength > MAX_CONFIG_BYTES) throw new Error("Configuration file exceeds the 5 MB local inspection limit.");
  if (/<!DOCTYPE|<!ENTITY/i.test(input)) throw new Error("DTD/entity declarations are not accepted for local inspection.");
  const xml = input.replace(/<!--[\\s\\S]*?-->/g, "");
  if (!/^\\s*<\\?xml[\\s\\S]*?\\?>\\s*<InternetGatewayDevice(?:\\s|>)/i.test(xml) &&
      !/^\\s*<InternetGatewayDevice(?:\\s|>)/i.test(xml)) {
    throw new Error("This does not look like a supported Huawei InternetGatewayDevice configuration-tree export.");
  }
  const sectionMatch = xml.match(/<ManagementServer\\b([^>]*)\\/?>(?:([\\s\\S]*?)<\\/ManagementServer\\s*>)?/i);
  if (!sectionMatch) throw new Error("The Huawei ManagementServer / TR-069 section was not found in this export.");
  const attrs = sectionMatch[1] || "";
  const body = sectionMatch[2] || "";
  const read = (name) => readAttribute(attrs, name) ?? readElement(body, name);
  const cwmp = normalizeBoolean(read("EnableCWMP"));
  const periodicInform = normalizeBoolean(read("PeriodicInformEnable"));
  const rawInterval = read("PeriodicInformInterval");
  const interval = rawInterval !== null && /^\\d{1,9}$/.test(rawInterval) ? Number(rawInterval) : null;
  const validInterval = Number.isSafeInteger(interval) && interval > 0 ? interval : null;
  const acsUrlConfigured = Boolean(read("URL"));
  const connectionReady = cwmp === "enabled" && periodicInform === "enabled" && validInterval !== null && acsUrlConfigured;
  return {
    format: "huawei-internet-gateway-device",
    cwmp,
    periodicInform,
    periodicInformIntervalSeconds: validInterval,
    acsUrlConfigured,
    managementServerFound: true,
    safeToRestore: false,
    connectionReady,
    warnings: [
      "This is a local diagnostic only; RouterGuard does not upload, store, decrypt or apply the configuration file.",
      cwmp !== "enabled" ? "CWMP is not confirmed enabled in this backup; a live RouterGuard connection is not established." : "",
      periodicInform !== "enabled" ? "Periodic Inform is not confirmed enabled; the router may not initiate its scheduled ACS contact." : "",
      validInterval === null ? "A valid positive Periodic Inform interval was not detected." : "",
      acsUrlConfigured ? "An ACS URL is already configured. Do not replace it unless you have confirmed it is customer-controlled and authorized." : "No ACS URL is configured in the detected ManagementServer section.",
      "All required backup indicators being present still does not prove authenticated live ACS connectivity or restore compatibility."
    ].filter(Boolean)
  };
}

export function inspectHuaweiConfigFile(file) {
  if (!file || typeof file.text !== "function") return Promise.reject(new Error("Select a configuration XML file."));
  if (file.size > MAX_CONFIG_BYTES) return Promise.reject(new Error("Configuration file exceeds the 5 MB local inspection limit."));
  return file.text().then(inspectHuaweiConfigText);
}
