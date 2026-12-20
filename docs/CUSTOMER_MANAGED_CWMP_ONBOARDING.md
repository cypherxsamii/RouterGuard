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
6. RouterGuard authenticates the per-device credential, checks the reported manufacturer/product class and optional serial, and binds the first authenticated serial when none was supplied.
7. The portal shows **Router authenticated and connected** only after a valid Inform is received. No router command is sent in this phase.

## Security controls

- HTTPS-only ACS endpoint.
- Unique high-entropy per-router credentials; only a one-way SHA-256 hash is stored.
- Account-authenticated enrollment and revocation.
- Owner authorization checkbox before credentials are issued.
- Router identity must match the selected integration; serial identity is bound on first successful Inform if the user did not enter it.
- Revoked credentials stop authenticating immediately.
- No router admin password, browser cookie, packet payload, DNS history, or device inventory is collected.
- XML body size is capped; DTD/entity declarations are rejected.
- The initial ACS implementation only acknowledges CWMP Inform. It does not issue SetParameterValues, Reboot, Download, or other write RPCs.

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

## Next implementation phase

After a real HG8546M test confirms CWMP Inform compatibility, add a read-only capability discovery RPC using the device's reported data model. Only then map supported parameters to router status, connected-device tables and counters. Write controls require exact parameter mapping, explicit owner confirmation, rollback/recovery tests and independent adapter verification. Traffic shaping and packet inspection remain separate data-plane capabilities and cannot be inferred from CWMP connectivity.
