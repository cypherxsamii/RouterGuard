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
  "activation_expiry_notifications", "support_requests",
  "router_cwmp_enrollments", "router_cwmp_auth_attempts"
];
for (const table of requiredTables) {
  assertQuery(`Required table ${table}`,
    `SELECT name FROM sqlite_master WHERE type='table' AND name='${table}'`,
    [table]);
}

const requiredColumns = {
  user: ["role", "twoFactorEnabled"],
  twoFactor: ["secret", "backupCodes", "verified", "failedVerificationCount", "lockedUntil"],
  activation_keys: ["max_routers"],
  router_cwmp_enrollments: [
    "expires_at", "revoked_at", "rpc_state", "rpc_id", "rpc_namespace",
    "device_info_json", "device_info_updated_at", "rpc_started_at", "rpc_profile",
    "rpc_kind", "rpc_host_count", "connected_hosts_json", "connected_hosts_updated_at",
    "connected_hosts_status", "rpc_host_interface_index", "rpc_host_interface_queue"
  ],
  router_cwmp_auth_attempts: ["ip_hash", "window_bucket", "attempts", "created_at"]
};
for (const [table, columns] of Object.entries(requiredColumns)) {
  const output = run(["wrangler", "d1", "execute", "routerguard-auth", "--local",
    "--command", `SELECT name FROM pragma_table_info('${table}')`]);
  const missing = columns.filter((column) => !output.includes(column));
  if (missing.length) throw new Error(`Required columns missing from ${table}: ${missing.join(", ")}`);
}

process.stdout.write("Local D1 migration and account/CWMP schema checks passed.\\n");
