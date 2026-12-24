-- Bounded, minimized read-only TR-181 connected-host inventory.
ALTER TABLE router_cwmp_enrollments ADD COLUMN rpc_kind TEXT NOT NULL DEFAULT 'device_info'
  CHECK (rpc_kind IN ('device_info','hosts_count','hosts'));
ALTER TABLE router_cwmp_enrollments ADD COLUMN rpc_host_count INTEGER NOT NULL DEFAULT 0
  CHECK (rpc_host_count >= 0 AND rpc_host_count <= 64);
ALTER TABLE router_cwmp_enrollments ADD COLUMN connected_hosts_json TEXT;
ALTER TABLE router_cwmp_enrollments ADD COLUMN connected_hosts_updated_at TEXT;
ALTER TABLE router_cwmp_enrollments ADD COLUMN connected_hosts_status TEXT NOT NULL DEFAULT 'not_requested'
  CHECK (connected_hosts_status IN ('not_requested','pending','available','empty','unsupported','error'));
