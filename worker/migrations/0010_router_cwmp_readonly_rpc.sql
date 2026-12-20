-- CWMP read-only RPC state and minimal device information cache.
ALTER TABLE router_cwmp_enrollments ADD COLUMN rpc_state TEXT NOT NULL DEFAULT 'idle' CHECK (rpc_state IN ('idle','queued','awaiting_response'));
ALTER TABLE router_cwmp_enrollments ADD COLUMN rpc_id TEXT;
ALTER TABLE router_cwmp_enrollments ADD COLUMN rpc_namespace TEXT;
ALTER TABLE router_cwmp_enrollments ADD COLUMN device_info_json TEXT;
ALTER TABLE router_cwmp_enrollments ADD COLUMN device_info_updated_at TEXT;
