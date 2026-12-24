const STATE_KEY = "routerguardConnectorState";

async function saveDeferredState() {
  const state = {
    available: false,
    deferred: true,
    requiresLocalAgent: false,
    gateway: null,
    checkedAt: new Date().toISOString(),
    message: "The optional browser connector is deferred. RouterGuard does not require a PC agent or localhost relay."
  };
  await chrome.storage.local.set({ [STATE_KEY]: state });
  return state;
}

chrome.runtime.onInstalled.addListener(() => {
  void saveDeferredState();
});

chrome.runtime.onStartup.addListener(() => {
  void saveDeferredState();
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "ROUTERGUARD_REFRESH_NETWORK" || message?.type === "ROUTERGUARD_GET_STATE") {
    chrome.storage.local.get(STATE_KEY).then(result => {
      const state = result[STATE_KEY] || null;
      if (message.type === "ROUTERGUARD_REFRESH_NETWORK") return saveDeferredState();
      return state;
    }).then(sendResponse);
    return true;
  }
  return false;
});
