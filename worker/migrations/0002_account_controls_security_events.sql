-- Account controls and searchable security history.
CREATE TABLE IF NOT EXISTS account_access_controls (
  account_id TEXT PRIMARY KEY NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active', 'disabled')),
  reason TEXT,
  updated_by TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS security_events (
  id TEXT PRIMARY KEY NOT NULL,
  account_id TEXT,
  email TEXT,
  event_type TEXT NOT NULL,
  ip_address TEXT,
  approximate_location TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_account_access_status
  ON account_access_controls(status);
CREATE INDEX IF NOT EXISTS idx_security_events_created
  ON security_events(created_at);
CREATE INDEX IF NOT EXISTS idx_security_events_account
  ON security_events(account_id, created_at);
