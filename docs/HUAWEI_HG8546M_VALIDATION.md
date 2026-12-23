# Huawei HG8546M read-only capability validation

## Purpose and current status

This document defines the evidence required before RouterGuard can mark any Huawei HG8546M feature as available. It is a validation plan, not proof of compatibility. No HG8546M firmware build is currently approved by this document, and the reported hardware revision 180F.A / firmware V5R020C00S255 remain unverified.

Do not infer an endpoint, parameter name, authentication flow or response format from another Huawei model, ISP image, online screenshot or a different HG8546M firmware revision.

## Required device evidence

Record these values from an owner-authorized router management session or other trusted router-side source:

| Evidence | Required handling |
| --- | --- |
| Manufacturer | Must be router-reported or authenticated protocol evidence; registry match is only a hint. |
| Exact model | Preserve the complete reported model string. |
| Hardware revision | Record exact value; do not infer from model family. |
| Firmware/software version | Preserve exact version/build string and any ISP customization identifier exposed by the device. |
| Device identity | Must be bound to the authenticated router-side identity evidence contract; a gateway IP or editable profile is insufficient. |
| Management channel | Document the protocol, owner-enabled setting, authentication method and granted read-only scope. |
| Observation time | Record when evidence was collected and enforce the existing short freshness window. |
| Test environment | Record browser/version, operating system, LAN relationship and whether the browser allowed the local request. |

Do not place router passwords, session cookies, authorization headers, serial numbers or unredacted configuration exports in GitHub issues, fixtures, logs or test snapshots. Use synthetic identifiers in committed fixtures.

## Capability evidence matrix

Every capability is independently evaluated for the exact model, hardware revision and firmware tuple. Unknown is the default until evidence is collected.

| Capability | Minimum evidence before marking available | Safe initial result |
| --- | --- | --- |
| Device identity | Authenticated router-side response containing exact model, hardware and firmware values, bound to the verified identity gate. | Unknown |
| Router status / uptime | Documented read-only response; field semantics and units verified against the router UI or vendor documentation. | Unknown |
| WAN/LAN interface status | Exact interface mapping and link/status semantics verified; no assumptions based on labels from another firmware. | Unknown |
| Connected clients | Router-authenticated client list with documented online/offline meaning; validate duplicate, missing and malformed entries. | Unknown |
| Wi-Fi radio / SSID status | Read-only fields verified; redact SSID and client identifiers from telemetry and test logs unless explicitly needed locally. | Unknown |
| Traffic counters | Counter direction, units, reset behavior and sampling interval verified; never label bytes as bits or infer per-client counters from aggregate values. | Unknown |
| DNS visibility | A documented owner-authorized source and precise visibility limits; do not claim encrypted DNS or HTTPS content inspection. | Unsupported until proven |
| Configuration export | Exact firmware's documented export behavior, file type and compatibility; keep file local and user-downloadable. | Unsupported until proven |
| Configuration import / restore | Exact-firmware compatibility, integrity checks, pre-change backup and tested recovery procedure. | Disabled |
| Reboot / scheduling | Documented local action, explicit owner confirmation and tested recovery/availability behavior. | Disabled |
| Firewall / forwarding / client restrictions | Exact writable API, authorization scope, validation, rollback and audit evidence. | Disabled |
| Factory reset | Separate, explicit destructive flow with clear ISP/ONT provisioning warning. | Disabled |

A visible page in the router's web UI does not by itself prove that a browser-origin API exists or that RouterGuard can safely call it.

## Read-only test requirements

Before enabling a read-only capability:

1. Use a real owner-authorized device with the exact model, hardware revision and firmware recorded.
2. Identify the documented interface or protocol without password guessing, hidden endpoint probing, port scanning or bypassing browser security.
3. Confirm the router-side authentication and read-only permission scope.
4. Confirm requests originate directly from the user's browser on the same LAN. No Worker proxy, cloud relay, localhost agent or middle PC is permitted.
5. Verify CORS, Private Network Access and Local Network Access behavior in supported browsers. If blocked, report the limitation; do not weaken browser security.
6. Capture sanitized response fixtures with secrets and personal device identifiers removed.
7. Test missing fields, malformed payloads, duplicate fields, unexpected types, stale evidence, mismatched identity and partial responses.
8. Compare displayed values with the router's own management UI and document units, meaning and known limitations.
9. Test unsupported and blocked states so the UI never renders sample data as live observations.

A browser-readable HTTP response proves only that a response was received. It does not prove physical router identity, ownership or authorization.

## Fixture and test naming

Committed fixtures should be named by an explicit, non-secret compatibility tuple, for example:

`huawei-hg8546m__hw-<sanitized-revision>__fw-<sanitized-build>__<capability>.json`

Do not create a fixture claiming to represent V5R020C00S255 until it has been collected from that exact firmware. Keep fixture provenance in a companion test note: collection date, source interface/protocol, verification method, sanitized fields and known gaps.

Tests must assert that:

- an unknown firmware tuple cannot inherit another firmware's available capabilities;
- a model-family match cannot enable an adapter;
- missing or mismatched router identity fails closed;
- expired identity evidence fails closed;
- malformed or ambiguous values are rejected rather than silently selected;
- browser-blocked requests remain blocked/unavailable, not offline;
- no credential, cookie or router session token is persisted or sent to the Worker;
- no write operation is exposed by a read-only capability profile.

## Promotion rule

Only promote a capability from unknown/requires_setup to available after exact-firmware evidence, automated tests and a successful same-LAN browser validation all agree. Record the exact supported tuple and limitations. A result for one ISP firmware image must not be generalized to all HG8546M units.

Until that evidence exists, RouterGuard must keep live device inventory, traffic counters and controls disabled for this profile and clearly label the integration as not verified.
