-- Track remaining bounded TR-098 LAN interfaces while one authenticated CWMP RPC is in flight.
ALTER TABLE router_cwmp_enrollments ADD COLUMN rpc_host_interface_queue TEXT NOT NULL DEFAULT '[]'
  CHECK (json_valid(rpc_host_interface_queue));