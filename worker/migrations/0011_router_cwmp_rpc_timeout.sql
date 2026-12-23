-- Track the start of each read-only CWMP RPC so abandoned transactions can expire safely.
ALTER TABLE router_cwmp_enrollments ADD COLUMN rpc_started_at TEXT;
