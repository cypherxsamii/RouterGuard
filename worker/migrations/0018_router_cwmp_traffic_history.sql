-- Store a bounded rolling history of authenticated TR-181 Ethernet traffic samples.
CREATE TABLE router_cwmp_traffic_history (
  id TEXT PRIMARY KEY,
  enrollment_id TEXT NOT NULL,
  observed_at TEXT NOT NULL,
  interface_index INTEGER NOT NULL CHECK (interface_index BETWEEN 1 AND 16),
  interface_name TEXT NOT NULL DEFAULT '',
  interface_status TEXT NOT NULL DEFAULT 'Unknown',
  bytes_sent TEXT,
  bytes_received TEXT,
  packets_sent TEXT,
  packets_received TEXT,
  tx_bytes_per_second TEXT,
  rx_bytes_per_second TEXT,
  rate_status TEXT NOT NULL CHECK (rate_status IN ('baseline','available','counter_reset','incomplete')),
  sample_interval_ms INTEGER CHECK (sample_interval_ms IS NULL OR sample_interval_ms BETWEEN 1000 AND 3600000)
);
CREATE INDEX idx_router_cwmp_traffic_history_enrollment_time
  ON router_cwmp_traffic_history(enrollment_id, observed_at DESC, interface_index);
