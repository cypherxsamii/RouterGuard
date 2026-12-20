const agent = document.getElementById("agent");
const gateway = document.getElementById("gateway");
const detail = document.getElementById("detail");
const refresh = document.getElementById("refresh");

function render(state) {
  if (!state) {
    agent.textContent = "Network discovery has not run yet.";
    gateway.textContent = "Gateway not detected";
    return;
  }
  agent.textContent = state.agentAvailable ? "Optional PC agent: connected" : "Optional PC agent: not installed / unavailable";
  gateway.textContent = state.gateway ? "Gateway: " + state.gateway : "Gateway not detected";
  detail.textContent = state.agentAvailable
    ? "Local route information was read from this PC. Router identity and ownership still require router-side verification."
    : "Install the optional agent for reliable gateway discovery. Browser-only mode cannot guarantee automatic router discovery.";
}

async function load() {
  const state = await chrome.runtime.sendMessage({ type: "ROUTERGUARD_GET_STATE" });
  render(state);
}

refresh.addEventListener("click", async () => {
  refresh.disabled = true;
  refresh.textContent = "Detecting…";
  try {
    const state = await chrome.runtime.sendMessage({ type: "ROUTERGUARD_REFRESH_NETWORK" });
    render(state);
  } finally {
    refresh.disabled = false;
    refresh.textContent = "Refresh network detection";
  }
});

void load();
