-- Store only one-way hashes of Cloudflare-provided client IPs for short-lived
-- CWMP authentication throttling. Raw IP addresses and credentials are never stored.
CREATE TABLE IF NOT EXISTS router_cwmp_auth_attempts (
  ip_hash TEXT NOT NULL,
  window_bucket INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  created_at TEXT NOT NULL,
  PRIMARY KEY (ip_hash, window_bucket)
);
CREATE INDEX IF NOT EXISTS idx_router_cwmp_auth_attempts_bucket
  ON router_cwmp_auth_attempts(window_bucket);
