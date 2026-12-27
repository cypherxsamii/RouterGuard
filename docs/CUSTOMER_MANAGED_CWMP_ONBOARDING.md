# Customer-managed TR-069 onboarding (read-only foundation)

## Purpose

This is a no-install customer-side connection path for routers whose TR-069/CWMP client exposes an editable, owner-controlled ACS configuration. The router initiates an outbound HTTPS connection to RouterGuard's ACS endpoint. No PC agent, browser extension, localhost service, or separate gateway is required for this management-plane connection.

This is **not** an inline security gateway. CWMP enrollment does not put RouterGuard in the internet traffic path, add unsupported firmware features, provide packet capture, or authorize router configuration changes.

## Current test target: Huawei EchoLife HS8145C5

The currently reported test device is:

- Model/product class: Huawei EchoLife HS8145C5
- Hardware revision: 180F.A
- Firmware: V5R019C20S142
- Gateway reported by the owner: 192.168.100.1
- TR-069 page: System Tools → TR-069
- Owner-reported ACS URL: blank
- Owner-reported Periodic Inform: enabled
- Owner-reported Connection Request Username: blank

These details are owner-reported and are not authenticated by RouterGuard. This exact model/hardware/firmware combination is registered as a **candidate only**, not verified compatibility.

**Critical unresolved prerequisite:** the owner has not yet confirmed whether the ACS URL field is editable or greyed/locked. No RouterGuard enrollment credentials should be generated or entered until the owner confirms that the field is editable and that they are authorized to manage that ACS setting. The owner must inspect the field only; do not change or save any router setting for this check.

A blank ACS URL means the reported periodic-inform setting does not, by itself, establish a connection to RouterGuard. A blank Connection Request Username does not prove that device-initiated Inform is unavailable; it concerns ACS-initiated connection requests. Neither observation proves that the ISP permits customer-managed ACS configuration.

If the ACS URL field is locked, or is controlled by the ISP, do not bypass the restriction or overwrite provider provisioning. This CWMP path is unavailable unless the owner/ISP authorizes an alternative. If editable, further checks are still required for HTTPS, authentication, Inform identity, and the supported data model. An editable field alone is not proof of compatibility.

## Customer flow (only after authorization and exact-device checks)

1. The user signs into RouterGuard and selects the saved router profile.
2. RouterGuard issues a unique CWMP username and 256-bit random secret. Only the SHA-256 hash is stored in D1; the secret is displayed once.
3. The owner confirms that the ACS settings are editable and under their authority, and explicitly authorizes use of a customer-managed ACS.
4. The owner configures the RouterGuard ACS URL and credentials in the router's own admin interface only after reviewing the service impact and preserving any required ISP configuration.
5. The router's own CWMP client initiates an HTTPS Inform request to RouterGuard.
6. RouterGuard authenticates the per-device credential and requires the reported manufacturer, product class and serial to match the exact enrollment values. The expected serial is mandatory; missing or mismatched serial identity is rejected.
7. After a valid Inform, the ACS acknowledges it and queues a bounded read-only `GetParameterValues` request for manufacturer, model, hardware version, software version and uptime using the legacy TR-098 `InternetGatewayDevice.DeviceInfo` paths.
8. If the CPE faults or the required identity fields are incomplete, the ACS retries once with the equivalent TR-181 `Device.DeviceInfo` paths and a fresh RPC ID. The five-minute response timeout, enrollment expiry and revocation checks remain enforced.
9. Authenticated-evidence status remains unavailable until DeviceInfo is complete, fresh and consistent with the authenticated Inform identity. A successful Inform alone is insufficient.

Do not share router credentials, ACS passwords, serial numbers, MAC addresses, GPON identifiers, cookies, or authorization headers in chat, issues, or logs.

## Security controls

- HTTPS-only ACS endpoint.
- Unique high-entropy per-router credentials; only a one-way SHA-256 hash is stored.
- Account-authenticated enrollment and revocation.
- Owner authorization and ACS-editability confirmations before credentials are issued.
- Router-reported serial identity must exactly match the expected serial recorded for the enrollment; it is not treated as an optional wildcard.
- Revoked credentials stop authenticating immediately.
- No router admin password, browser cookie, packet payload, DNS history, or device inventory is collected by the DeviceInfo identity exchange.
- XML body size is capped; DTD/entity declarations are rejected.
- The ACS issues only the bounded read-only `GetParameterValues` identity/uptime request described above. It does not issue `SetParameterValues`, `Reboot`, `Download`, or other configuration/write RPCs.
- RPC responses must carry the expected CWMP ID. Only allowlisted DeviceInfo values are persisted; arbitrary parameters and secrets are discarded.
- TR-098 is tried first; a single TR-181 fallback is allowed after a fault or incomplete identity response. A second failure ends the poll without enabling controls.

## What this phase does not do

- Does not inspect or proxy internet traffic.
- Does not apply filtering before the existing router.
- Does not prove connected-client inventory, per-device traffic attribution, or traffic counters merely from CWMP enrollment.
- Does not change WAN, PPPoE, VLAN, Wi-Fi, firewall, DNS, QoS, or firmware settings.
- Does not claim ownership from a MAC address, SSID, serial number, or reachable login page alone.
- Does not bypass ISP locks, provider-managed ACS settings, or router authorization controls.

The authenticated device-initiated challenge proves control of the configured CWMP credential and binds router-reported identity. The account owner must still attest that they are authorized to administer the device.

## Verification and acceptance boundary

The HS8145C5 / hardware 180F.A / firmware V5R019C20S142 remains **unverified** until an owner-authorized physical test establishes all of the following:

- The ACS URL field is editable and the owner is authorized to manage it.
- The device can initiate an outbound HTTPS connection to the configured ACS.
- The device accepts the required authentication method.
- Inform manufacturer, OUI, product class and serial are valid and consistent.
- The expected serial is bound to the enrollment and exact device identity is authenticated.
- The exact firmware returns complete, fresh DeviceInfo through one of the supported data models.

A green build, model-registry match, browser profile, manually entered hardware revision, or candidate management-channel entry is not physical-device verification. Production deployment also needs independent confirmation; a merged PR or successful CI run alone does not prove a live router connection.

Only after this exact-device test passes should separate read-only status and connected-client capabilities be considered, and only where documented parameters are independently tested. Traffic counters, DNS visibility, traffic shaping, packet inspection and all write controls remain separate capabilities. None can be inferred from CWMP connectivity or DeviceInfo success.
