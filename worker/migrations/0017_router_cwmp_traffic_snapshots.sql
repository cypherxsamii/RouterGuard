-- Persist bounded, authenticated TR-181 Ethernet counter snapshots for CWMP enrollments.
ALTER TABLE router_cwmp_enrollments ADD COLUMN traffic_counters_json TEXT
  CHECK (traffic_counters_json IS NULL OR json_valid(traffic_counters_json));
ALTER TABLE router_cwmp_enrollments ADD COLUMN traffic_counters_updated_at TEXT;
ALTER TABLE router_cwmp_enrollments ADD COLUMN traffic_counters_status TEXT NOT NULL DEFAULT 'not_requested'
  CHECK (traffic_counters_status IN ('not_requested','pending','available','empty','unsupported','error'));
