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

const query = `
SELECT 'table:' || name AS item
FROM sqlite_master
WHERE type = 'table'
  AND name IN ('user', 'session', 'account', 'verification', 'twoFactor',
               'activation_keys', 'activation_key_activations',
               'admin_audit_events', 'account_access_controls', 'account_security_events', 'campaign_sends', 'activation_expiry_notifications', 'support_requests', 'router_cwmp_enrollments', 'router_cwmp_auth_attempts')
UNION ALL
SELECT 'column:user.' || name FROM pragma_table_info('user')
WHERE name IN ('role', 'twoFactorEnabled')
UNION ALL
SELECT 'column:twoFactor.' || name FROM pragma_table_info('twoFactor')
WHERE name IN ('secret', 'backupCodes', 'verified', 'failedVerificationCount', 'lockedUntil')
UNION ALL
SELECT 'column:activation_keys.' || name FROM pragma_table_info('activation_keys')
WHERE name IN ('max_routers')
UNION ALL
SELECT 'column:router_cwmp_enrollments.' || name FROM pragma_table_info('router_cwmp_enrollments')
WHERE name IN ('expires_at', 'revoked_at', 'rpc_state', 'rpc_id', 'rpc_namespace', 'device_info_json', 'device_info_updated_at', 'rpc_started_at', 'rpc_profile', 'rpc_kind', 'rpc_host_count', 'connected_hosts_json', 'connected_hosts_updated_at', 'connected_hosts_status', 'rpc_host_interface_index', 'rpc_host_interface_queue')
UNION ALL
SELECT 'column:router_cwmp_auth_attempts.' || name FROM pragma_table_info('router_cwmp_auth_attempts')
WHERE name IN ('ip_hash', 'window_bucket', 'attempts', 'created_at');

`;
const output = run(["wrangler", "d1", "execute", "routerguard-auth", "--local", "--command", query]);
const expected = [
  "table:user", "table:session", "table:account", "table:verification",
  "table:twoFactor", "table:activation_keys", "table:activation_key_activations",
  "table:admin_audit_events", "table:account_access_controls", "table:account_security_events",
  "column:user.role", "column:user.twoFactorEnabled",
  "column:twoFactor.secret", "column:twoFactor.backupCodes",
  "column:twoFactor.verified", "column:twoFactor.failedVerificationCount",
  "column:twoFactor.lockedUntil", "column:activation_keys.max_routers", "table:campaign_sends", "table:activation_expiry_notifications", "table:support_requests", "table:router_cwmp_enrollments", "table:router_cwmp_auth_attempts", "column:router_cwmp_enrollments.expires_at", "column:router_cwmp_enrollments.revoked_at", "column:router_cwmp_enrollments.rpc_state", "column:router_cwmp_enrollments.rpc_id", "column:router_cwmp_enrollments.rpc_namespace", "column:router_cwmp_enrollments.device_info_json", "column:router_cwmp_enrollments.device_info_updated_at", "column:router_cwmp_enrollments.rpc_started_at", "column:router_cwmp_enrollments.rpc_profile", "column:router_cwmp_enrollments.rpc_kind", "column:router_cwmp_enrollments.rpc_host_count", "column:router_cwmp_enrollments.connected_hosts_json", "column:router_cwmp_enrollments.connected_hosts_updated_at", "column:router_cwmp_enrollments.connected_hosts_status", "column:router_cwmp_enrollments.rpc_host_interface_index", "column:router_cwmp_enrollments.rpc_host_interface_queue", "column:router_cwmp_auth_attempts.ip_hash", "column:router_cwmp_auth_attempts.window_bucket", "column:router_cwmp_auth_attempts.attempts", "column:router_cwmp_auth_attempts.created_at"
];
const missing = expected.filter((item) => !output.includes(item));
if (missing.length) {
  process.stderr.write(output);
  throw new Error(`D1 schema is missing: ${missing.join(", ")}`);
}
process.stdout.write("Local D1 migration and account-schema checks passed.\n");
