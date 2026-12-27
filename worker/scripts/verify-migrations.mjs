import { spawnSync } from "node:child_process";

function run(args) {
  const result = spawnSync("npx", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  if (result.status !== 0) {
    process.stderr.write(result.stdout || "");
    process.stderr.write(result.stderr || "");
    throw new Error(`Command failed: npx ${args.join(" ")}`);
  }
  return result.stdout + result.stderr;
}

run(["wrangler", "d1", "migrations", "apply", "routerguard-auth", "--local"]);

function assertQuery(label, query, expected) {
  const output = run(["wrangler", "d1", "execute", "routerguard-auth", "--local", "--command", query]);
  const missing = expected.filter((item) => !output.includes(item));
  if (missing.length) {
    process.stderr.write(output);
    throw new Error(`${label} is missing: ${missing.join(", ")}`);
  }
}

const requiredTables = [
  "user", "session", "account", "verification", "twoFactor",
  "activation_keys", "activation_key_activations", "admin_audit_events",
  "account_access_controls", "account_security_events", "campaign_sends",
  "activation_expiry_notifications", "campaign_send_recipients", "support_requests",
  "router_cwmp_enrollments", "router_cwmp_auth_attempts", "rateLimit"
];
for (const table of requiredTables) {
  assertQuery(`Required table ${table}`,
    `SELECT name FROM sqlite_master WHERE type='table' AND name='${table}'`,
    [table]);
}

const requiredColumns = {
  user: ["role", "twoFactorEnabled"],
  rateLimit: ["id", "key", "count", "lastRequest"],
  twoFactor: ["secret", "backupCodes", "verified", "failedVerificationCount", "lockedUntil"],
  activation_keys: ["max_routers"],
  campaign_send_recipients: ["request_id", "email", "status", "error", "updated_at"],
  router_cwmp_enrollments: [
    "expires_at", "revoked_at", "rpc_state", "rpc_id", "rpc_namespace",
    "device_info_json", "device_info_updated_at", "rpc_started_at", "rpc_profile",
    "rpc_kind", "rpc_host_count", "connected_hosts_json", "connected_hosts_updated_at",
    "connected_hosts_status", "rpc_host_interface_index", "rpc_host_interface_queue", "traffic_counters_json", "traffic_counters_updated_at", "traffic_counters_status", "wifi_inventory_json", "wifi_inventory_updated_at", "wifi_inventory_status", "wifi_metadata_json", "wifi_metadata_updated_at", "wifi_metadata_status"
  ],
  router_cwmp_auth_attempts: ["ip_hash", "window_bucket", "attempts", "created_at"]
};
for (const [table, columns] of Object.entries(requiredColumns)) {
  const output = run(["wrangler", "d1", "execute", "routerguard-auth", "--local",
    "--command", `SELECT name FROM pragma_table_info('${table}')`]);
  const missing = columns.filter((column) => !output.includes(column));
  if (missing.length) throw new Error(`Required columns missing from ${table}: ${missing.join(", ")}`);
}

// Parse the same deterministic quota-ranking query used by the Worker against local D1.
assertQuery("CWMP entitlement quota reconciliation",
  "WITH ranked AS (" +
  " SELECT r.id, ROW_NUMBER() OVER (PARTITION BY r.account_id ORDER BY r.created_at ASC,r.id ASC) AS enrollment_rank," +
  " COALESCE((SELECT k.max_routers FROM activation_key_activations a JOIN activation_keys k ON k.id=a.key_id" +
  " WHERE a.account_id=r.account_id AND a.deactivated_at IS NULL AND k.status='active' AND k.expires_at>'2099-01-01T00:00:00.000Z'" +
  " ORDER BY CASE k.plan WHEN 'pro' THEN 2 WHEN 'advanced' THEN 1 ELSE 0 END DESC,k.expires_at DESC LIMIT 1),1) AS max_routers" +
  " FROM router_cwmp_enrollments r WHERE r.status IN ('pending','connected') AND r.expires_at>'2099-01-01T00:00:00.000Z'" +
  ") SELECT id FROM ranked WHERE enrollment_rank>max_routers",
  []);
process.stdout.write("Local D1 migration and account/CWMP schema checks passed.\\n");
