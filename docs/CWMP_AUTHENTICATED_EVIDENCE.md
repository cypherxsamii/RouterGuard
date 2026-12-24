# CWMP authenticated evidence status

RouterGuard receives a router-initiated CWMP Inform authenticated with the unique per-enrollment credential, then requests a bounded read-only DeviceInfo set through `GetParameterValues`. The evidence assessment helper reports whether the enrollment has a fresh authenticated channel, complete fresh DeviceInfo and consistent router-reported identity.

The assessment requires a connected, unexpired enrollment; a fresh Inform no older than five minutes; matching manufacturer, product class and serial identity; complete read-only DeviceInfo values for manufacturer, model, hardware revision and software version; and a DeviceInfo observation no older than five minutes. The ACS requests standard TR-098 paths first and allows one TR-181 fallback after a fault or incomplete identity response. The response must match the currently expected CWMP RPC ID. Mismatches, stale timestamps, missing fields, and malformed stored data fail closed.

This status is deliberately not proof of physical ownership and does not authorize router commands. The response always keeps `routerOwnership: not_verified` and `routerControlAuthorized: false`. Exact firmware adapter verification, capability verification, independent router-side authorization and rollback requirements remain separate gates. CWMP is a management-plane channel, not an inline traffic gateway.
