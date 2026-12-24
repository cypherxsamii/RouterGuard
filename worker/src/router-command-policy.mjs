const ACTIONS = Object.freeze({
  read_status: { capability: "router_status", minimumPlan: "basic", write: false },
  read_clients: { capability: "connected_devices", minimumPlan: "basic", write: false },
  read_counters: { capability: "traffic_counters", minimumPlan: "advanced", write: false },
  read_dns: { capability: "dns_insights", minimumPlan: "advanced", write: false },
  block_device: { capability: "device_restrictions", minimumPlan: "advanced", write: true },
  unblock_device: { capability: "device_restrictions", minimumPlan: "advanced", write: true },
  set_dns: { capability: "dns_insights", minimumPlan: "advanced", write: true },
  set_qos: { capability: "qos", minimumPlan: "pro", write: true },
  reboot: { capability: "router_reboot", minimumPlan: "pro", write: true },
  restore_config: { capability: "config_restore", minimumPlan: "pro", write: true }
});
const PLAN_RANK = Object.freeze({ basic: 0, advanced: 1, pro: 2 });
const ALLOWED_FIELDS = new Set([
  "routerProfileId", "gateway", "integrationId", "action", "ownerConfirmed", "profileAttestation"
]);
function isPrivateGateway(value) {
  if (typeof value !== "string" || value.length === 0 || value !== value.trim()) return false;
  const parts = value.split(".");
  if (parts.length === 4 && parts.every((part) => /^(0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255)) {
    const [a, b] = parts.map(Number);
    return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  }
  if (!value.includes(":") || value.includes("%") || !/^[0-9a-f:]+$/i.test(value)) return false;
  try {
    const hostname = new URL("http://[" + value + "]/").hostname.toLowerCase();
    const address = hostname.startsWith("[") && hostname.endsWith("]") ? hostname.slice(1, -1) : "";
    return address.startsWith("fc") || address.startsWith("fd");
  } catch {
    return false;
  }
}
export function authorizeRouterCommand(input, trustedEvidence = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { allowed: false, code: "invalid_request", reason: "A command request object is required." };
  const inputPrototype = Object.getPrototypeOf(input);
  if (inputPrototype !== Object.prototype && inputPrototype !== null) return { allowed: false, code: "invalid_request", reason: "Command requests must contain their own plain-object fields." };
  if (Object.keys(input).some((key) => !ALLOWED_FIELDS.has(key))) return { allowed: false, code: "unexpected_field", reason: "Unknown fields are not accepted. Router credentials, cookies and tokens must never be submitted." };
  const requiredInputFields = ["routerProfileId", "gateway", "integrationId", "action"];
  if (requiredInputFields.some((field) => !Object.hasOwn(input, field))) return { allowed: false, code: "invalid_request", reason: "Required command fields must be explicitly supplied by the caller." };
  if (typeof input.routerProfileId !== "string" || !/^[a-zA-Z0-9_-]{8,100}$/.test(input.routerProfileId)) return { allowed: false, code: "invalid_profile", reason: "A valid saved router profile ID is required." };
  if (!isPrivateGateway(input.gateway)) return { allowed: false, code: "invalid_gateway", reason: "Only an explicitly selected RFC1918 IPv4 or ULA IPv6 gateway is allowed." };
  if (typeof input.integrationId !== "string" || !/^[a-z0-9-]{3,80}$/.test(input.integrationId)) return { allowed: false, code: "invalid_integration", reason: "A registered router integration is required." };
  if (typeof input.action !== "string" || !Object.hasOwn(ACTIONS, input.action)) return { allowed: false, code: "unsupported_action", reason: "This router operation is not in the approved action allowlist." };
  const action = ACTIONS[input.action];
  if (!trustedEvidence || typeof trustedEvidence !== "object" || Array.isArray(trustedEvidence)) return { allowed: false, code: "plan_required", reason: "Trusted server policy evidence is missing or malformed." };
  const requiredEvidenceFields = ["plan", "integrationId", "adapterVerified", "capabilityVerified", "routerIdentityVerified", "routerSideAuthorizationVerified"];
  if (requiredEvidenceFields.some((field) => !Object.hasOwn(trustedEvidence, field))) return { allowed: false, code: "plan_required", reason: "Required trusted server policy evidence must be explicitly supplied." };
  if (trustedEvidence.integrationId !== input.integrationId) return { allowed: false, code: "integration_mismatch", reason: "The verified router adapter must match the integration selected in this command." };
  if (!Object.hasOwn(PLAN_RANK, trustedEvidence.plan) || PLAN_RANK[trustedEvidence.plan] < PLAN_RANK[action.minimumPlan]) return { allowed: false, code: "plan_required", reason: "The account plan does not include this operation." };
  if (trustedEvidence.adapterVerified !== true || trustedEvidence.capabilityVerified !== true) return { allowed: false, code: "capability_unverified", reason: "The exact router adapter and requested capability must be verified by the server before execution." };
  if (trustedEvidence.routerIdentityVerified !== true) return { allowed: false, code: "router_identity_unverified", reason: "The router identity must be verified through an authenticated router management channel before execution." };
  if (trustedEvidence.routerSideAuthorizationVerified !== true) return { allowed: false, code: "router_side_authorization_required", reason: "The router itself must verify and authorize this session before execution." };
  if (action.write && (!Object.hasOwn(input, "ownerConfirmed") || input.ownerConfirmed !== true)) return { allowed: false, code: "owner_confirmation_required", reason: "The router owner must explicitly confirm this change in the portal." };
  if (action.write && (!Object.hasOwn(trustedEvidence, "recoveryPrepared") || trustedEvidence.recoveryPrepared !== true)) return { allowed: false, code: "recovery_required", reason: "A tested rollback or recovery path must be explicitly recorded by the server before this change." };
  return { allowed: true, code: "authorized_for_browser_execution", reason: "Backend policy checks passed. The browser must still obtain router-side authorization and pass browser network security checks." , action: input.action, capability: action.capability, write: action.write };
}
export function routerCommandActionNames() {
  return Object.keys(ACTIONS);
}
