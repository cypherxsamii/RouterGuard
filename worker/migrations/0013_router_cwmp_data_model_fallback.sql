-- Track which standard CWMP data model is being queried for read-only identity data.
ALTER TABLE router_cwmp_enrollments ADD COLUMN rpc_profile TEXT NOT NULL DEFAULT 'igd' CHECK (rpc_profile IN ('igd','device2'));
