-- Minimal support request throttle history. Message contents are emailed, not stored in D1.
CREATE TABLE IF NOT EXISTS support_requests (
  id TEXT PRIMARY KEY NOT NULL,
  account_id TEXT NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('plan', 'contact', 'report')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_support_requests_account_created
  ON support_requests(account_id, created_at);
