const AGENT_HOST = "com.routerguard.agent";
const STATE_KEY = "routerguardConnectorState";
const ALARM_NAME = "routerguard-network-check";

function isPrivateIPv4(value) {
  if (typeof value !== "string") return false;
  const parts = value.split(".");
  if (parts.length !== 4 || !parts.every(part => /^\d{1,3}$/.test(part) && Number(part) <= 255)) return false;
  const [a, b] = parts.map(Number);
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

function askAgent(message) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendNativeMessage(AGENT_HOST, message, response => {
      const error = chrome.runtime.lastError;
      if (error) return reject(new Error(error.message));
      if (!response || response.ok !== true) return reject(new Error(response?.error || "Local agent did not return a valid response."));
      resolve(response);
    });
  });
}

async function refreshNetworkContext() {
  try {
    const response = await askAgent({ protocol: 1, action: "get_network_context" });
    const gateway = isPrivateIPv4(response.gateway) ? response.gateway : null;
    const localAddress = isPrivateIPv4(response.localAddress) ? response.localAddress : null;
    const state = {
      agentAvailable: true,
      gateway,
      localAddress,
      interfaceName: typeof response.interfaceName === "string" ? response.interfaceName.slice(0, 80) : null,
      networkFingerprint: typeof response.networkFingerprint === "string" ? response.networkFingerprint.slice(0, 128) : null,
      checkedAt: new Date().toISOString(),
      discovery: gateway ? "gateway_from_local_route_table" : "agent_available_gateway_unavailable"
    };
    await chrome.storage.local.set({ [STATE_KEY]: state });
    return state;
  } catch (error) {
    const state = {
      agentAvailable: false,
      gateway: null,
      localAddress: null,
      interfaceName: null,
      networkFingerprint: null,
      checkedAt: new Date().toISOString(),
      discovery: "optional_agent_not_installed",
      message: String(error?.message || "Local agent unavailable").slice(0, 180)
    };
    await chrome.storage.local.set({ [STATE_KEY]: state });
    return state;
  }
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create(ALARM_NAME, { periodInMinutes: 1 });
  void refreshNetworkContext();
});

chrome.runtime.onStartup.addListener(() => {
  chrome.alarms.create(ALARM_NAME, { periodInMinutes: 1 });
  void refreshNetworkContext();
});

chrome.alarms.onAlarm.addListener(alarm => {
  if (alarm.name === ALARM_NAME) void refreshNetworkContext();
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "ROUTERGUARD_REFRESH_NETWORK") {
    refreshNetworkContext().then(sendResponse).catch(error => sendResponse({ error: String(error) }));
    return true;
  }
  if (message?.type === "ROUTERGUARD_GET_STATE") {
    chrome.storage.local.get(STATE_KEY).then(result => sendResponse(result[STATE_KEY] || null));
    return true;
  }
  return false;
});
