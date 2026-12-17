-- RouterGuard-owned application tables.
-- Better Auth core and two-factor tables must be generated from the installed
-- Better Auth version and applied separately before enabling authentication.

CREATE TABLE IF NOT EXISTS activation_keys (
  id TEXT PRIMARY KEY NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  plan TEXT NOT NULL CHECK (plan IN ('basic', 'advanced', 'pro')),
  status TEXT NOT NULL CHECK (status IN ('active', 'deactivated', 'revoked', 'expired')),
  expires_at TEXT NOT NULL,
  max_activations INTEGER NOT NULL CHECK (max_activations > 0),
  activation_count INTEGER NOT NULL DEFAULT 0 CHECK (activation_count >= 0),
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  revoked_at TEXT,
  revoke_reason TEXT
);

CREATE TABLE IF NOT EXISTS activation_key_activations (
  id TEXT PRIMARY KEY NOT NULL,
  key_id TEXT NOT NULL REFERENCES activation_keys(id),
  account_id TEXT NOT NULL,
  activated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deactivated_at TEXT,
  UNIQUE(key_id, account_id)
);

CREATE TABLE IF NOT EXISTS admin_audit_events (
  id TEXT PRIMARY KEY NOT NULL,
  admin_account_id TEXT NOT NULL,
  action TEXT NOT NULL,
  target_id TEXT,
  reason TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  metadata_json TEXT
);

CREATE INDEX IF NOT EXISTS idx_activation_keys_status_expiry
  ON activation_keys(status, expires_at);
CREATE INDEX IF NOT EXISTS idx_key_activations_account
  ON activation_key_activations(account_id);
CREATE INDEX IF NOT EXISTS idx_admin_audit_created
  ON admin_audit_events(created_at);
