# D1 migration reconciliation notes

## Why this exists

Some deployed D1 databases may have a migration ledger that differs from the
current repository history. In the observed RouterGuard database, the ledger
contains `0001_routerguard_security.sql`,
`0002_account_controls_security_events.sql`, and
`0003_account_access_controls.sql`, while the repository contains
`0001_routerguard_security.sql`, `0002_better_auth_schema.sql`,
`0003_account_access_controls.sql`, and
`0004_activation_key_router_limits.sql`, `0005_campaign_and_expiry_notifications.sql`, `0006_support_requests.sql`, and `0007_account_security_events.sql`.

A row in `d1_migrations` records a migration name; it does not prove that a
different file with a similar numeric prefix ran. Inspect the actual schema and
the pending migration list before applying anything remotely.

## Expected current schema

- Better Auth tables and RouterGuard-owned tables must exist.
- `activation_keys.max_routers` is required by the activation-key API. Migration
  `0004_activation_key_router_limits.sql` adds it with a default of `1` for
  existing keys.
- `0006_support_requests.sql` adds minimal request timestamps for per-account support-form cooldowns; the submitted message body is delivered by email and is not stored in D1.
- `0007_account_security_events.sql` creates an account-owned event table for supported security actions. It is deliberately separate from any legacy `security_events` table because the deployed legacy schema may differ.
- `0002_better_auth_schema.sql` uses `CREATE TABLE IF NOT EXISTS`. It fills in
  missing tables/indexes, but it does **not** rebuild existing tables or repair
  their nullability/default constraints.
- Existing deployed Better Auth tables may therefore have nullable
  `role`, `twoFactorEnabled`, or two-factor state columns. Do not rebuild
  these tables just to make their declarations match the migration text. Any
  future constraint-normalization migration must be separately designed,
  tested with populated tables, and reviewed for foreign-key preservation.

Migration `0008_router_cwmp_enrollments.sql` adds the customer-managed TR-069 enrollment registry. It stores only a hash of the RouterGuard-issued ACS secret and minimal router identity/contact metadata. Migrations `0009` and `0010` add finite credential expiry and a read-only DeviceInfo RPC state/cache. Migration `0011_router_cwmp_rpc_timeout.sql` tracks each read-only RPC start time so abandoned transactions expire after five minutes and a later authenticated Inform can safely queue a fresh read-only request. Migration `0012_router_cwmp_auth_rate_limits.sql` adds short-lived, one-way-hashed counters for failed CWMP authentication attempts. No configuration-changing RPCs are supported. Migration `0017_router_cwmp_traffic_snapshots.sql` adds bounded read-only TR-181 Ethernet counter snapshots. Derived byte-per-second rates are calculated from successive authenticated snapshots; historical samples remain in the user's browser rather than accumulating in backend D1 storage. Counter resets and incomplete samples are explicitly marked; a first sample is only a baseline. No live packet inspection, shaping, firewall mutation, or blocking is implied. Migration `0018_router_cwmp_wifi_inventory.sql` adds a bounded read-only Wi-Fi object-count snapshot using TR-181 (radios, SSIDs, access points) with a TR-098 WLANConfiguration-count fallback. It does not request SSID names, passwords, security keys, or Wi-Fi configuration values; unsupported data models remain explicitly unsupported.

## Safe rollout procedure

1. Back up the remote D1 database before any schema write.
2. Run `wrangler d1 migrations list routerguard-auth --remote` and inspect the
   pending list. Do not infer it from migration IDs alone.
3. Confirm every pending migration against the actual deployed schema and migration ledger, including `0007_account_security_events.sql`. The repository and deployed migration histories have previously differed; do not run the workflow if unrelated or unexpected migrations are pending.
4. Apply only after explicit production approval:
   `wrangler d1 migrations apply routerguard-auth --remote`.
5. Re-run the local/remote schema checks and call the Worker `/ready` endpoint.
   The readiness endpoint checks required column presence, including the account security event table; it does not verify Gmail delivery, OAuth validity, or end-to-end signup.

Never mark a migration as applied manually merely to silence a mismatch. Never
run a remote migration as part of CI.


## One-time initial administrator promotion

The initial owner account is promoted with the reviewed SQL script at
`worker/scripts/promote-initial-admin.sql`. It is deliberately **not** a public
HTTP endpoint and is not included in automatic migrations. Before running it,
back up the remote D1 database and confirm that the target email has completed
signup and email verification. Run the script against the `routerguard-auth`
remote D1 database using the Cloudflare D1 console or an authorized operator's
`wrangler d1 execute routerguard-auth --remote --file=worker/scripts/promote-initial-admin.sql`.
The update matches only the configured owner email, requires `emailVerified = 1`,
and only changes a normal/null role to `admin`; it does not create an account,
change credentials, or reset MFA. Check that `promoted_rows` is exactly `1`.
If it is `0`, stop and verify that the existing account is registered and
verified; do not weaken the SQL predicate. After promotion, sign in through the
normal user portal with the existing credentials, open Settings, and enroll
TOTP. Admin API routes continue to deny access until MFA is successfully
verified and enabled.
