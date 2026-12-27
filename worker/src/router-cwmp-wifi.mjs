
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
/** Build bounded TR-181 metadata paths containing only non-secret operational fields. */
export function buildTr181WifiMetadataParameterPaths(values) {
  if (!values || typeof values !== "object" || Array.isArray(values)) throw new Error("invalid_cwmp_wifi_values");
  const radios = readCount(values[COUNT_PATHS.radios], MAX_RADIOS);
  const ssids = readCount(values[COUNT_PATHS.ssids], MAX_SSIDS);
  const accessPoints = readCount(values[COUNT_PATHS.accessPoints], MAX_ACCESS_POINTS);
  if (!radios && !ssids && !accessPoints) throw new Error("cwmp_wifi_inventory_unsupported");
  const paths = [];
  for (let index = 1; index <= (radios?.boundedCount ?? 0); index++) {
    const root = "Device.WiFi.Radio." + index;
    paths.push(root + ".Enable", root + ".Status", root + ".Channel", root + ".OperatingFrequencyBand");
  }
  for (let index = 1; index <= (ssids?.boundedCount ?? 0); index++) {
    const root = "Device.WiFi.SSID." + index;
    paths.push(root + ".Enable", root + ".Status");
  }
  for (let index = 1; index <= (accessPoints?.boundedCount ?? 0); index++) {
    const root = "Device.WiFi.AccessPoint." + index;
    paths.push(root + ".Enable", root + ".Status");
  }
  return paths;
}
/** Build bounded TR-098 metadata paths without SSID names or key material. */
export function buildTr098WifiMetadataParameterPaths(values) {
  if (!values || typeof values !== "object" || Array.isArray(values)) throw new Error("invalid_cwmp_wifi_values");
  const count = readCount(values["InternetGatewayDevice.LANDevice.1.WLANConfigurationNumberOfEntries"], MAX_SSIDS);
  if (!count) throw new Error("cwmp_wifi_inventory_unsupported");
  const paths = [];
  for (let index = 1; index <= count.boundedCount; index++) {
    const root = "InternetGatewayDevice.LANDevice.1.WLANConfiguration." + index;
    paths.push(root + ".Enable", root + ".Status", root + ".Channel");
  }
  return paths;
}
/** Normalize only standard TR-181 Wi-Fi object counts; never request credentials or keys. */
/** Normalize the standard TR-098 WLANConfiguration table count for legacy IGD devices. */
export function normalizeTr098WifiInventoryCounts(values) {
  if (!values || typeof values !== "object" || Array.isArray(values)) {
    throw new Error("invalid_cwmp_wifi_values");
  }
  const wlanConfigurations = readCount(
    values["InternetGatewayDevice.LANDevice.1.WLANConfigurationNumberOfEntries"],
    MAX_SSIDS
  );
  if (!wlanConfigurations) throw new Error("cwmp_wifi_inventory_unsupported");
  return {
    dataModel: "TR-098 InternetGatewayDevice",
    radios: null,
    ssids: null,
    accessPoints: null,
    wlanConfigurations,
    partial: false
  };
}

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

/** Keep only bounded operational metadata; ignore every unrecognized parameter. */
export function normalizeWifiMetadata(values, profile = "device2") {
  if (!values || typeof values !== "object" || Array.isArray(values) || !["device2", "igd"].includes(profile)) {
    throw new Error("invalid_cwmp_wifi_values");
  }
  const result = { dataModel: profile === "igd" ? "TR-098 InternetGatewayDevice" : "TR-181 Device.WiFi", radios: [], ssids: [], accessPoints: [], wlanConfigurations: [] };
  const readBoolean = value => typeof value === "string" && /^(true|false|1|0)$/i.test(value) ? (/^(true|1)$/i.test(value)) : null;
  const readText = value => typeof value === "string" && value.length <= 64 && /^[A-Za-z0-9 _.-]+$/.test(value) ? value : null;
  if (profile === "device2") {
    for (let i=1;i<=MAX_RADIOS;i++) {
      const root="Device.WiFi.Radio."+i, item={index:i};
      for (const field of ["Enable","Status","Channel","OperatingFrequencyBand"]) {
        const value=values[root+"."+field];
        if (value === undefined) continue;
        if (field === "Enable") item.enable=readBoolean(value);
        else if (field === "Channel") item.channel=typeof value==="string"&&/^\\d{1,3}$/.test(value)&&Number(value)<=196?Number(value):null;
        else item[field==="Status"?"status":"frequencyBand"]=readText(value);
      }
      if(Object.keys(item).length>1) result.radios.push(item);
    }
    for (const [kind,max,root] of [["ssids",MAX_SSIDS,"Device.WiFi.SSID."],["accessPoints",MAX_ACCESS_POINTS,"Device.WiFi.AccessPoint."]]) {
      for(let i=1;i<=max;i++){
        const item={index:i};
        for(const field of ["Enable","Status"]){
          const value=values[root+i+"."+field];
          if(value===undefined)continue;
          if(field==="Enable")item.enable=readBoolean(value);else item.status=readText(value);
        }
        if(Object.keys(item).length>1)result[kind].push(item);
      }
    }
  } else {
    for(let i=1;i<=MAX_SSIDS;i++){
      const root="InternetGatewayDevice.LANDevice.1.WLANConfiguration."+i,item={index:i};
      for(const field of ["Enable","Status","Channel"]){
        const value=values[root+"."+field];if(value===undefined)continue;
        if(field==="Enable")item.enable=readBoolean(value);
        else if(field==="Channel")item.channel=typeof value==="string"&&/^\\d{1,3}$/.test(value)&&Number(value)<=196?Number(value):null;
        else item.status=readText(value);
      }
      if(Object.keys(item).length>1)result.wlanConfigurations.push(item);
    }
  }
  return result;
}
