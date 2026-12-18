-- Per-key router entitlement limit. Existing keys retain a conservative one-router limit.
ALTER TABLE activation_keys ADD COLUMN max_routers INTEGER NOT NULL DEFAULT 1 CHECK (max_routers BETWEEN 1 AND 100);
