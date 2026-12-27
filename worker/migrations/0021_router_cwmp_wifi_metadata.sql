-- Keep Wi-Fi operational metadata separate from the existing inventory-count snapshot.
ALTER TABLE router_cwmp_enrollments ADD COLUMN wifi_metadata_json TEXT
  CHECK (wifi_metadata_json IS NULL OR json_valid(wifi_metadata_json));
ALTER TABLE router_cwmp_enrollments ADD COLUMN wifi_metadata_updated_at TEXT;
ALTER TABLE router_cwmp_enrollments ADD COLUMN wifi_metadata_status TEXT NOT NULL DEFAULT 'not_requested'
  CHECK (wifi_metadata_status IN ('not_requested','pending','available','unsupported','error'));
