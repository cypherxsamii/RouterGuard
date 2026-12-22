# CWMP authenticated evidence status

RouterGuard may receive a router-initiated CWMP Inform authenticated with the unique per-enrollment credential. The evidence assessment helper reports only whether the enrollment has a fresh authenticated channel and consistent router-reported identity.

The assessment requires a connected, unexpired enrollment; a fresh Inform no older than five minutes; matching manufacturer, product class and serial identity; and complete read-only DeviceInfo values for manufacturer, model, hardware revision and software version. Mismatches, stale timestamps, missing fields, and malformed stored data fail closed.

This status is deliberately not proof of physical ownership and does not authorize router commands. The response always keeps `routerOwnership: not_verified` and `routerControlAuthorized: false`. Exact firmware adapter verification, capability verification, independent router-side authorization and rollback requirements remain separate gates. CWMP is a management-plane channel, not an inline traffic gateway.
