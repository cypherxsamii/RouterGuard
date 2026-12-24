-- Persist the bounded TR-098 LANDevice instance selected for host inventory.
ALTER TABLE router_cwmp_enrollments ADD COLUMN rpc_host_interface_index INTEGER NOT NULL DEFAULT 1
  CHECK (rpc_host_interface_index >= 1 AND rpc_host_interface_index <= 4);
