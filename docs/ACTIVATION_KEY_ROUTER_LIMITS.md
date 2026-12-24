# Activation-key router limits

Migration `0004_activation_key_router_limits.sql` adds a per-key router allowance. Existing keys receive a conservative default allowance of one router. New admin-issued keys store an explicit limit from 1–100.

## Current enforcement

The Worker applies this allowance server-side when creating customer-managed CWMP enrollments:
- Only unexpired, pending or connected CWMP enrollments count against the account's active router allowance.
- The enrollment insert repeats the quota and profile-uniqueness checks atomically, so simultaneous requests cannot exceed the configured count.
- A second active/pending enrollment for the same browser-local router profile is rejected.
- The same account cannot create another active/pending enrollment for the same manufacturer, product class and router serial number, even under a different profile ID. Serial comparisons are case-insensitive.
- Expired enrollments are retired before a replacement is considered; revoked/expired rows do not consume active slots.

## Limits and evidence boundaries

This is a quota on active CWMP enrollment records, not proof of physical ownership and not a quota on every locally saved profile. A serial number is supplied by the account owner and then compared with the serial reported by the authenticated CWMP client. This binds the enrollment to the reported serial, but does not independently prove legal ownership or prevent a dishonest owner from claiming different serials for separate attempts.

The limit does not apply to unconnected browser-only profile metadata. Do not treat a manually entered gateway IP, model label or serial number as proof of router identity. The authenticated CWMP identity evidence remains separate from ownership and router-control authorization.

Future non-CWMP adapters must enforce their own server-side quota using a verified stable device identity; do not count arbitrary browser profiles as verified routers.
