-- Customer-managed TR-069/CWMP enrollment. Store only RouterGuard-issued credential hashes and minimal identity evidence.
CREATE TABLE IF NOT EXISTS router_cwmp_enrollments (
  id TEXT PRIMARY KEY NOT NULL,
  account_id TEXT NOT NULL,
  router_profile_id TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE,
  secret_hash TEXT NOT NULL,
  expected_manufacturer TEXT NOT NULL,
  expected_product_class TEXT NOT NULL,
  expected_serial_number TEXT,
  observed_manufacturer TEXT,
  observed_oui TEXT,
  observed_product_class TEXT,
  observed_serial_number TEXT,
  status TEXT NOT NULL CHECK (status IN ('pending', 'connected', 'revoked')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  last_inform_at TEXT,
  inform_count INTEGER NOT NULL DEFAULT 0 CHECK (inform_count >= 0)
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_router_cwmp_active_profile
  ON router_cwmp_enrollments(account_id, router_profile_id)
  WHERE status IN ('pending', 'connected');
CREATE INDEX IF NOT EXISTS idx_router_cwmp_account_status
  ON router_cwmp_enrollments(account_id, status, created_at);
CREATE INDEX IF NOT EXISTS idx_router_cwmp_username_status
  ON router_cwmp_enrollments(username, status);
