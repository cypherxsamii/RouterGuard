# Router integration registry foundation

## Purpose

The Worker exposes a versioned, read-only catalog at `GET /api/router-integrations`. The catalog describes adapter identity, firmware verification state, local-access expectations, feature plan tiers and known limitations. It is metadata only: the Worker does not connect to a user's private router.

## First entry: Huawei HG8546M

- Model: Huawei HG8546M
- Hardware revision reported by owner: `180F.A` (not independently verified)
- Firmware reported by owner: `V5R020C00S255` (not independently verified or tested)
- Tested firmware versions: none
- Integration status: not verified
- Automatic browser detection: not implemented
- Local protocol/API: not confirmed
- Router credentials and cookies: remain in the router's own origin/session

Feature states are intentionally conservative. A plan tier indicates the minimum entitlement required if a feature is eventually implemented; it does not mean the router currently supports that feature. The router's exact firmware and a successful end-to-end test are required before a feature can be marked available.

## Security boundary

- The catalog is public, read-only integration metadata.
- It contains no user-specific router details or credentials.
- It does not expose router endpoints, passwords, cookies, tokens or private network addresses.
- It does not perform router discovery, monitoring or configuration.
- Actual protected router actions must later enforce both server-side plan entitlement and verified adapter capability, and require owner authorization for write operations.
- No D1 migration, production deployment or Worker secret change is required for this static registry foundation.

## Next verification work

1. Treat `180F.A` and `V5R020C00S255` as owner-reported identifiers; confirm them against the router information page or label.
2. Inspect the router's own UI and vendor/ISP documentation for a safe read-only interface.
3. Test a read-only identity/status request from the supported browser context.
4. Verify exact model and firmware before enabling connected-device data.
5. Add write operations only after a separate security review and explicit owner-confirmed tests.


## CWMP read-only data-model compatibility

The ACS requests only the allowlisted device identity and uptime fields. It first queries the legacy TR-098 InternetGatewayDevice.DeviceInfo paths. If the router returns a CWMP fault or an incomplete allowlisted identity result, the ACS queues one bounded retry using TR-181 Device.DeviceInfo paths. A second fault/empty result ends the cycle without enabling controls. The retry profile is persisted per enrollment, uses a fresh RPC ID, remains subject to the existing five-minute RPC timeout and enrollment expiry, and does not request credentials, WAN configuration, Wi-Fi secrets or traffic payloads.

This fallback is protocol-level compatibility, not model certification. A router is still unverified until its exact model, hardware revision, firmware, owner authorization and live read-only response are tested.
