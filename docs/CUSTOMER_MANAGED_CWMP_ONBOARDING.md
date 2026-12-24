# Customer-managed TR-069 onboarding (read-only foundation)

## Purpose

This is the first no-install customer-side connection path for routers that expose an editable TR-069/CWMP client. The router initiates an outbound HTTPS connection to RouterGuard's ACS endpoint. The customer does not install a PC agent, browser extension, or separate gateway for this management connection.

This is a **management-plane enrollment**, not an inline security gateway. It can establish an authenticated router-to-portal link and verify the router-reported identity. It does not by itself put RouterGuard before the router's traffic, add unsupported firmware features, provide packet capture, or authorize configuration changes.

## Customer flow

1. The user signs into RouterGuard and selects the saved router profile.
2. RouterGuard issues a unique CWMP username and 256-bit random secret. Only the SHA-256 hash is stored in D1; the secret is displayed once.
3. The user opens the router's original admin interface and locates its TR-069, CWMP, or ACS settings.
4. The user enters the RouterGuard ACS URL, username, and password only if those settings are editable and under their authority.
5. The router's own CWMP client initiates an HTTPS Inform request to RouterGuard.
6. RouterGuard authenticates the per-device credential and requires the reported manufacturer, product class and serial to match the exact values supplied at enrollment. A serial number is mandatory; an Inform with a different or missing serial is rejected.
7. After a valid Inform, the ACS acknowledges it and queues one bounded read-only `GetParameterValues` request for manufacturer, model, hardware version, software version and uptime using the legacy TR-098 `InternetGatewayDevice.DeviceInfo` paths.
8. If the CPE faults or the required identity fields are incomplete, the ACS retries once with the equivalent TR-181 `Device.DeviceInfo` paths and a fresh RPC ID. The five-minute response timeout, enrollment expiry and revocation checks remain enforced.
9. The portal's authenticated-evidence status remains unavailable until the read-only DeviceInfo is complete, fresh and consistent with the Inform identity. A successful Inform alone is not sufficient.

## Security controls

- HTTPS-only ACS endpoint.
- Unique high-entropy per-router credentials; only a one-way SHA-256 hash is stored.
- Account-authenticated enrollment and revocation.
- Owner authorization checkbox before credentials are issued.
- Router identity must match the selected integration; serial identity is bound on first successful Inform if the user did not enter it.
- Revoked credentials stop authenticating immediately.
- No router admin password, browser cookie, packet payload, DNS history, or device inventory is collected.
- XML body size is capped; DTD/entity declarations are rejected.
- The ACS issues only the bounded read-only `GetParameterValues` identity/uptime request described above. It does not issue `SetParameterValues`, `Reboot`, `Download`, or other configuration/write RPCs.
- RPC responses must carry the expected CWMP ID. Only allowlisted DeviceInfo values are persisted; arbitrary parameters and secrets are discarded.
- TR-098 is tried first; a single TR-181 fallback is allowed after a fault or incomplete identity response. A second failure ends the poll without enabling controls.

## Huawei HG8546M status

The repository lists HG8546M / hardware 180F.A / owner-reported firmware V5R020C00S255 as **not verified**. TR-069 is a candidate management channel only. The exact firmware must be tested for:
- whether TR-069/CWMP is enabled;
- whether the ACS URL and connection credentials are editable by the customer;
- whether the CPE supports HTTPS and HTTP Basic authentication to the ACS;
- whether the CPE sends a standards-compatible Inform with Manufacturer, OUI, ProductClass and SerialNumber;
- whether a currently configured ACS is already in use.

Do not overwrite an existing provider-managed ACS configuration unless the customer is authorized to replace it and understands the service impact. If the fields are locked or the device requires unsupported authentication, this no-install path is unavailable on that firmware. Do not guess credentials or bypass the lock.

## What this phase does not do

- Does not inspect or proxy internet traffic.
- Does not apply filtering before the existing router.
- Does not automatically list connected clients or traffic counters.
- Does not change WAN, PPPoE, VLAN, Wi-Fi, firewall, DNS, QoS, or firmware settings.
- Does not claim legal ownership from a MAC address, SSID, serial number, or reachable login page alone. The authenticated device-initiated challenge proves control of the configured CWMP credential and binds the router-reported identity; the account owner must still attest they administer the device.

## Current implementation boundary and next phase

The repository implements the bounded read-only DeviceInfo RPC flow above, but this is protocol-level compatibility rather than exact-model certification. The HG8546M hardware 180F.A / firmware V5R020C00S255 remains unverified until a real owner-authorized test confirms editable ACS settings, HTTPS/Basic authentication, Inform behavior and the reported data-model paths on that exact firmware.

The next phase is to verify that exact firmware and then add separate read-only status and connected-client capabilities only where the device exposes documented, tested parameters. Traffic counters, DNS visibility, traffic shaping, packet inspection and all write controls remain separate capabilities; none can be inferred from CWMP connectivity or DeviceInfo success.
