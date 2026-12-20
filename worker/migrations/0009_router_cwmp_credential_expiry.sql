-- Give every RouterGuard-issued CWMP credential a finite lifetime.
-- Existing enrollments receive a 90-day window from their original creation time.
ALTER TABLE router_cwmp_enrollments ADD COLUMN expires_at TEXT;
ALTER TABLE router_cwmp_enrollments ADD COLUMN revoked_at TEXT;
UPDATE router_cwmp_enrollments
SET expires_at = strftime('%Y-%m-%dT%H:%M:%fZ', created_at, '+90 days')
WHERE expires_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_router_cwmp_username_expiry
  ON router_cwmp_enrollments(username, expires_at, status);
