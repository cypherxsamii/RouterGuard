-- Persist each recipient outcome so interrupted admin campaign requests can be reconciled safely.
CREATE TABLE IF NOT EXISTS campaign_send_recipients (
  request_id TEXT NOT NULL,
  email TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending','sending','sent','failed')),
  error TEXT,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (request_id, email),
  FOREIGN KEY (request_id) REFERENCES campaign_sends(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_campaign_send_recipients_status
  ON campaign_send_recipients(request_id, status);
