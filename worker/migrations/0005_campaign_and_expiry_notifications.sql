-- Campaign idempotency and scheduled plan-expiry reminder tracking.
CREATE TABLE IF NOT EXISTS campaign_sends (
  id TEXT PRIMARY KEY NOT NULL,
  admin_account_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS activation_expiry_notifications (
  activation_id TEXT NOT NULL,
  reminder_type TEXT NOT NULL CHECK (reminder_type IN ('10_day','3_day','expired')),
  sent_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (activation_id, reminder_type)
);
CREATE INDEX IF NOT EXISTS idx_activation_expiry_notifications_sent ON activation_expiry_notifications(sent_at);
