const agent = document.getElementById("agent");
const gateway = document.getElementById("gateway");
const detail = document.getElementById("detail");
const refresh = document.getElementById("refresh");

function render() {
  agent.textContent = "Browser connector: deferred";
  gateway.textContent = "No PC agent or local relay required";
  detail.textContent = "RouterGuard works as a web portal. This placeholder extension does not discover gateways or connect to router settings.";
}

refresh.addEventListener("click", () => {
  render();
});

render();
