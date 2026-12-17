# Admin activation keys and settings reset

## Activation-key lifecycle (planned backend feature)

The admin console UI is intentionally a preview until server-side authentication and persistence exist. It must not generate real keys in the browser.

An authorized administrator will be able to:
- Generate a cryptographically random, high-entropy activation key.
- Assign exactly one plan (Basic, Advanced or Pro), a validity period (hours/days/custom expiry), and an activation-count limit.
- Activate, deactivate, revoke, or expire a key.
- View issue time, first activation, expiry, activation count, assigned account, current status, and admin audit events.

Security requirements:
- Require an authenticated admin role and recent re-authentication or MFA for key creation/revocation.
- Generate keys server-side using a cryptographically secure random generator; display the plaintext once only.
- Store only a strong keyed hash/digest of the key, never the plaintext.
- Enforce plan entitlement, activation count, expiry and revocation in server-side API middleware on every privileged request. Hiding UI buttons is not authorization.
- Make activation atomic to prevent concurrent reuse; use database transactions/conditional updates.
- Record immutable audit events with admin ID, action, key ID, timestamp and reason. Never log raw keys.
- Revoke access immediately, invalidate active entitlement/session grants as appropriate, and support support/admin review.
- Do not place signing secrets or admin credentials in frontend code, GitHub, or public client bundles.

Suggested D1 data model (future migration):
- `activation_keys`: id, key_hash, plan, status, expires_at, max_activations, activation_count, created_by, created_at, revoked_at, revoke_reason.
- `activation_key_activations`: id, key_id, account_id, activated_at, deactivated_at.
- `admin_audit_events`: id, admin_account_id, action, target_id, reason, created_at, metadata_json.

## Default settings reset and undo

The settings prototype now supports:
- Save current preferences in this browser.
- Reset all preferences to the original safe defaults.
- Before resetting, keep the current preferences as a one-level backup.
- Undo the most recent reset to restore that backup.

Original defaults: read-only on, confirmation required, new-device notifications on, guest access off, 5 GB starter quota, 30-day starter expiry, and notify/suspend preference set to suspend only where gateway enforcement is actually verified.

The current prototype stores these preferences in browser local storage only. Production settings need authenticated per-account/per-network storage, audit history and server-side policy enforcement. The reset/undo operation must later become atomic and permission-checked.
