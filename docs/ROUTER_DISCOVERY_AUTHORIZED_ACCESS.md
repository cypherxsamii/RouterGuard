# Router discovery and authorized access flow

## Browser connection flow

1. RouterGuard may show public network metadata from the Worker connection context. This does not identify a private gateway or router model.
2. The owner manually saves one private gateway: RFC1918 IPv4 or IPv6 Unique Local Address (ULA). Global IPv6, loopback, link-local and zone-scoped targets are rejected.
3. The browser makes a limited, credential-free GET to the exact saved management origin. A readable response proves only that an HTTP service responded.
4. CORS, TLS, Private Network Access or Local Network Access may prevent the browser from reading a response. The UI must report the browser/network restriction, not claim the router is offline.
5. The profile stores owner-entered model, firmware, protocol, port and notes in browser-local storage. Router passwords and router-origin cookies are never requested or stored by RouterGuard.

## Authorization and safety boundaries

- No private subnet scan, port sweep, credential guessing, cookie extraction or browser-security bypass.
- Only the explicitly saved private gateway is attempted by the browser connection assistant.
- Router login remains on the router's own management page. Opening it does not grant RouterGuard access to its cookies, DOM or authenticated session.
- The browser connection assistant makes no write requests and must not call a router connected merely because a login page responds.
- No PC agent, localhost service, browser extension, middle-PC relay, cloud traffic proxy or exposed customer-router management port is required.
- The Worker coordinates account sessions, plan checks, policy and audit metadata; it is not a member of the user's LAN and does not route internet traffic.

## Plan and capability policy

- A plan below the feature's minimum tier is locked.
- An adapter that declares unsupported remains unsupported, regardless of plan.
- Unknown firmware/capability remains not verified.
- A capability requiring owner-side configuration is setup required.
- A verified write feature without explicit owner authorization remains authorization required.
- Only a plan-entitled, exact-model/firmware-verified and correctly authorized feature may be available.

## Huawei HG8546M browser evidence

Public HG8546M documentation describes status/device-information pages, but RouterGuard's browser probe checks only the root management page on the exact saved gateway. It does not parse private pages, authenticate, infer a firmware API or enable controls. The reported hardware revision 180F.A and firmware V5R020C00S255 remain unverified until tested on the owner's device.

The browser cannot read authenticated router pages cross-origin unless the router explicitly permits the origin and local-network request. No CORS/PNA bypass, proxy relay, credential guessing or port scan is introduced.

## Customer-managed CWMP / ACS onboarding

RouterGuard has a separate customer-managed TR-069/CWMP enrollment path for the Huawei HG8546M candidate. The router's own CWMP client initiates outbound HTTPS to the RouterGuard ACS endpoint after the customer configures the generated ACS URL and per-router credentials in the router's own management page. This is a management-plane connection, not an inline gateway or traffic relay.

Enrollment requires a verified RouterGuard account with authenticator MFA, explicit owner confirmation, an exact manufacturer/model and a serial number supplied at enrollment. The ACS authenticates the unique RouterGuard-issued credential and requires the CPE-reported manufacturer, product class and serial to match the enrollment. Duplicate active/pending serial enrollments for the same account/manufacturer/product-class tuple are rejected. The router allowance applies to active/pending CWMP enrollments; it does not prove legal ownership or count every browser-only profile.

Do not overwrite an existing provider-managed ACS setting unless the customer is authorized and understands the impact. A successful Inform proves the authenticated device-to-ACS credential and the reported identity binding; it does not establish legal ownership, prove exact firmware compatibility or authorize router control.

## Read-only CWMP DeviceInfo polling

After an authenticated Inform, the ACS acknowledges the Inform and queues one bounded read-only `GetParameterValues` request for:
- manufacturer;
- model name;
- hardware version;
- software version;
- uptime.

The first request uses the standard TR-098 `InternetGatewayDevice.DeviceInfo` paths. If the CPE returns a CWMP Fault or the required identity fields are incomplete, the ACS queues exactly one TR-181 `Device.DeviceInfo` retry with a fresh RPC ID. The response must carry the currently expected CWMP ID. The five-minute RPC timeout, enrollment expiry and revocation checks remain enforced.

Only allowlisted DeviceInfo fields are stored. Unknown paths—including Wi-Fi passphrases, account credentials, WAN secrets and arbitrary vendor parameters—are discarded. Input size, parameter count and value lengths are bounded; uptime must be numeric. A second fault or incomplete response ends the cycle without enabling controls.

The portal exposes the raw allowlisted read-only DeviceInfo and an evidence assessment. Fresh authenticated Inform plus complete fresh DeviceInfo is still not proof of physical ownership and does not authorize router control. This is protocol-level compatibility, not exact-model certification.

## Current limitations and next validation

The exact HG8546M hardware 180F.A / firmware V5R020C00S255 remains unverified. A real owner-authorized test must confirm that the firmware exposes editable ACS settings, supports HTTPS and HTTP Basic authentication, sends a compatible Inform, and returns the expected TR-098 or TR-181 DeviceInfo paths.

No connected-device inventory, traffic counters, DNS history, packet capture, traffic shaping, firewall writes, client blocking, reboot, configuration restore or factory reset is implemented by this CWMP flow. These require separate documented parameters, exact-model/firmware tests, owner confirmation, audit evidence and a safe recovery path. Factory reset and firmware upgrade remain separately guarded because ISP/ONT provisioning may be disrupted.
