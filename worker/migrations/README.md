# D1 migration reconciliation notes

## Why this exists

Some deployed D1 databases may have a migration ledger that differs from the
current repository history. In the observed RouterGuard database, the ledger
contains `0001_routerguard_security.sql`,
`0002_account_controls_security_events.sql`, and
`0003_account_access_controls.sql`, while the repository contains
`0001_routerguard_security.sql`, `0002_better_auth_schema.sql`,
`0003_account_access_controls.sql`, and
`0004_activation_key_router_limits.sql`.

A row in `d1_migrations` records a migration name; it does not prove that a
different file with a similar numeric prefix ran. Inspect the actual schema and
the pending migration list before applying anything remotely.

## Expected current schema

- Better Auth tables and RouterGuard-owned tables must exist.
- `activation_keys.max_routers` is required by the activation-key API. Migration
  `0004_activation_key_router_limits.sql` adds it with a default of `1` for
  existing keys.
- `0002_better_auth_schema.sql` uses `CREATE TABLE IF NOT EXISTS`. It fills in
  missing tables/indexes, but it does **not** rebuild existing tables or repair
  their nullability/default constraints.
- Existing deployed Better Auth tables may therefore have nullable
  `role`, `twoFactorEnabled`, or two-factor state columns. Do not rebuild
  these tables just to make their declarations match the migration text. Any
  future constraint-normalization migration must be separately designed,
  tested with populated tables, and reviewed for foreign-key preservation.

## Safe rollout procedure

1. Back up the remote D1 database before any schema write.
2. Run `wrangler d1 migrations list routerguard-auth --remote` and inspect the
   pending list. Do not infer it from migration IDs alone.
3. Confirm the pending files are exactly the intended Better Auth schema
   migration and router-limit migration, and inspect their SQL.
4. Apply only after explicit production approval:
   `wrangler d1 migrations apply routerguard-auth --remote`.
5. Re-run the local/remote schema checks and call the Worker `/ready` endpoint.
   The readiness endpoint checks required column presence; it does not verify
   Gmail delivery, OAuth validity, or end-to-end signup.

Never mark a migration as applied manually merely to silence a mismatch. Never
run a remote migration as part of CI.
