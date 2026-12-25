-- Store one bounded, read-only TR-181 Wi-Fi inventory summary per CWMP enrollment.
ALTER TABLE router_cwmp_enrollments ADD COLUMN wifi_inventory_json TEXT
  CHECK (wifi_inventory_json IS NULL OR json_valid(wifi_inventory_json));
ALTER TABLE router_cwmp_enrollments ADD COLUMN wifi_inventory_updated_at TEXT;
ALTER TABLE router_cwmp_enrollments ADD COLUMN wifi_inventory_status TEXT NOT NULL DEFAULT 'not_requested'
  CHECK (wifi_inventory_status IN ('not_requested','pending','available','unsupported','error'));
