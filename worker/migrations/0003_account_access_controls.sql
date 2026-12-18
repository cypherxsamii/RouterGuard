-- Minimal current account-access state only; no security or activity history.
-- Existing account records are preserved. One row per account is updated in place.
CREATE TABLE IF NOT EXISTS account_access_controls (
  account_id TEXT PRIMARY KEY NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active', 'disabled')),
  reason TEXT,
  updated_by TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_account_access_status
  ON account_access_controls(status);
