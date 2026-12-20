# Router discovery and authorized access flow

## Current browser flow

1. RouterGuard identifies public network metadata from the Worker connection context. This does not identify a private gateway or router model.
2. A saved, owner-entered private IPv4 gateway is the only target for the browser connection attempt.
3. On the Overview page, the browser tries the saved management origin over HTTPS and then HTTP (or the manually selected protocol), using a credential-free GET request.
4. A readable HTTP response means only that a management web server responded. It is not proof of router identity, authenticated access, or permission to change settings.
5. CORS, TLS and Private Network Access can prevent the browser from reading a response. The UI reports this as a browser/network restriction rather than claiming the router is offline.
6. The owner can manually add ISP, hardware revision, firmware, management URL, protocol, port, optional username and notes. These details are stored in browser local storage for that profile. Router passwords are never requested or stored.

## Authorization and safety boundaries

- No private subnet scan, port sweep, credential guessing, cookie extraction or browser-security bypass.
- Only the private gateway explicitly saved by the user is attempted.
- Router login remains on the router's own management page.
- No write request is made by the connection assistant.
- The UI must not call the router connected merely because its login page responded.

## Plan and capability policy

The compatibility report combines the account plan with the adapter capability state:
- Plan below minimum tier: locked.
- Adapter says unsupported: unsupported, regardless of plan.
- Adapter unknown: not verified.
- Adapter requires setup: setup required.
- Verified write feature without explicit owner authorization: authorization required.
- Only a plan-entitled, verified, correctly authorized feature can be available.

## Remaining integration work

A browser-only website cannot reliably enumerate a default gateway or inspect arbitrary router firmware. Exact vendor APIs and firmware-specific authentication flows must be confirmed per model/ISP. Next adapter work must verify one exact router/firmware combination with owner-provided authorization, then add read-only status and connected-device access first. Traffic shaping, blocking, DNS changes and other write controls remain disabled until each operation has a verified API, permission check, confirmation UX, audit trail and safe rollback.


## Huawei HG8546M browser discovery evidence

Public HG8546M documentation describes a web management interface with Status > Device Information and Status > User Device Information. A published HG8546M operator guide shows the web entry page at `/index.asp`. RouterGuard therefore performs an additional credential-free GET for `/index.asp` on the exact saved private gateway, after the root page, over the selected HTTPS/HTTP protocol. This is only a page-reachability probe; it does not parse private pages, authenticate, infer the firmware API, or enable controls. ISP firmware and hardware revisions vary, so the exact `V5R020C00S255` / `180F.A` endpoint behavior remains unverified until tested on the owner's device.

The browser cannot read authenticated router pages cross-origin unless the router explicitly permits the origin and private-network request. No CORS/PNA bypass, proxy relay, local agent, credential guessing, or port scan is introduced. TR-069 is ISP/ACS management infrastructure, not a browser-side local API that RouterGuard can safely assume access to.
\n\n## Physical ownership verification and firmware policy\n\nA browser-only page cannot reliably read the Wi-Fi SSID/BSSID, enumerate the default gateway, or prove that a responding private IP is the same physical ONT selected by the user. A RouterGuard account-bound profile attestation is not proof of router ownership. The live-session gate therefore remains closed until a firmware-specific adapter performs an authenticated router-side challenge, binds the result to a stable device identity, and exposes a reliable authorization-expiry/loss signal. The adapter must not infer ownership from a profile label, gateway reachability, public IP, or user confirmation alone.\n\nRouterGuard must not fetch, recommend, upload, or flash generic firmware. For an ISP-provisioned GPON ONT, any firmware change must be supplied and approved by the ISP/Huawei for the exact hardware revision and optical-network provisioning. The ISP/OLT may depend on vendor-specific software, OMCI profiles, GPON serial/password provisioning, VLAN, voice and TR-069 settings. An incompatible image can interrupt service or brick the ONT. Firmware upgrade is out of scope until a verified vendor/ISP package, integrity check, exact hardware compatibility, backup, power/recovery procedure, and explicit owner confirmation are available.\n

## Customer-managed CWMP / ACS onboarding

RouterGuard now has a separate customer-managed TR-069/CWMP enrollment foundation for the HG8546M candidate. The router's CWMP client initiates outbound HTTPS to the RouterGuard ACS endpoint after the customer configures the generated ACS URL and per-router credentials in the router's own management page. This avoids a PC agent, browser extension, extra gateway, inbound customer-router port, or ISP-side integration when the customer can edit the router's ACS settings.

The ACS currently authenticates the unique RouterGuard-issued credential, validates the CPE-reported manufacturer/product class and optional serial, binds the first authenticated serial when none was supplied, and acknowledges only the CWMP Inform. It does not issue configuration RPCs or collect traffic data. Exact HG8546M firmware support, editable ACS settings, HTTPS Basic authentication and data-model compatibility remain unverified.

Do not overwrite an existing provider-managed ACS setting unless the customer is authorized and understands the impact. A successful CWMP Inform verifies the authenticated device-to-ACS connection and reported identity; it does not by itself establish legal ownership, expose every router capability, or place RouterGuard inline before internet traffic.


## Read-only CWMP device-information parsing foundation

RouterGuard now defines a strict allowlist parser for a future authenticated GetParameterValuesResponse handler. It recognizes only manufacturer, model name, hardware version, software version and uptime under the standard TR-098 and TR-181 DeviceInfo roots. Unknown paths—including Wi-Fi passphrases, account credentials, WAN secrets and arbitrary vendor parameters—are discarded. Input size, parameter count and value lengths are bounded; uptime must be numeric.

This parser is a safety boundary only. The ACS does not yet queue or issue GetParameterValues, correlate RPC sessions, persist returned device information, or display firmware details. Those require a separately tested CWMP request/response state machine and exact-model data-model verification. No device-information feature should be advertised as live until that protocol flow is implemented and tested against a supported router.


## Read-only CWMP RPC session

After a valid authenticated Inform, the ACS queues one read-only GetParameterValues request for the standard TR-098 DeviceInfo manufacturer, model, hardware version, software version and uptime paths. The next empty CPE POST receives that request; the response must carry the matching CWMP ID before the allowlisted parser stores the minimal result. Unsupported CWMP Fault responses clear the pending request without retrying or changing router settings. RPC state is persisted per enrollment so a Worker instance does not need in-memory session state.

This is best-effort and model-dependent. It currently requests the TR-098 InternetGatewayDevice.DeviceInfo paths only; routers exposing only TR-181 may return a CWMP Fault and no information will be shown. Exact HG8546M firmware/data-model support remains unverified. No write RPCs, traffic capture, connected-device inventory or blocking controls are included.
