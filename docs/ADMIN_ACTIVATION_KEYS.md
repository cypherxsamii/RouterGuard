# Admin activation keys and settings reset

## Activation-key lifecycle (implemented backend)

The admin console uses authenticated Worker APIs; it does not generate keys in the browser. The key-management endpoints require a verified admin account and authenticator-based MFA.

Current behavior:
- The Worker generates 24 cryptographically random bytes and formats the key as `RG-` plus 48 hexadecimal characters.
- The plaintext key is returned once for the admin to copy. Only its SHA-256 digest is stored in D1.
- Admins can create Advanced or Pro keys with an expiry from 1–3650 days, an activation limit from 1–1000, and a CWMP router allowance from 1–100.
- The user redeems a key through the authenticated account API. Conditional database updates reserve an activation slot and roll it back if the activation row cannot be created.
- The Worker checks key status, expiry and activation count; plan entitlement is loaded server-side rather than accepted from browser input.
- Admins can revoke a key with a required reason. Affected users are notified. A revoked, unexpired key can be reopened; its original expiry and activation limit remain unchanged.
- The account can deactivate its own activation. The account entitlement endpoint returns the effective plan, expiry, activation ID and router allowance.
- The CWMP enrollment endpoint enforces the router allowance against active/pending CWMP enrollments and prevents duplicate active serials for the same account/manufacturer/model tuple.

The admin key list endpoint returns the most recent 100 keys. The admin panel also shows the latest 100 key-creation, key-revocation, key-reopening, account-access, Gmail test and campaign-delivery events from `admin_audit_events`. The Worker retains only the latest 1,000 audit events to keep D1 storage bounded; this is not a complete activity feed for every admin action. The implementation does not yet provide custom feature-by-feature key entitlements or a unique physical-router quota for browser-only profiles. Never imply those features are live.

Security boundaries:
- The backend is authoritative; hiding UI controls is not authorization.
- Router passwords and router-origin cookies are never part of activation-key APIs.
- Raw keys must never be written to logs, analytics or audit metadata.
- Plan changes, router enrollment and protected actions must continue to check active server-side entitlement state.

## Default settings reset and undo

The settings prototype now supports:
- Save current preferences in this browser.
- Reset all preferences to the original safe defaults.
- Before resetting, keep the current preferences as a one-level backup.
- Undo the most recent reset to restore that backup.

Original defaults: read-only on, confirmation required, new-device notifications on, guest access off, 5 GB starter quota, 30-day starter expiry, and notify/suspend preference set to suspend only where gateway enforcement is actually verified.

The current prototype stores these preferences in browser local storage only. Production settings need authenticated per-account/per-network storage, audit history and server-side policy enforcement. The reset/undo operation must later become atomic and permission-checked.
