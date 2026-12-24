# RouterGuard cloud-first router connection architecture

## Product requirement

RouterGuard must not require a customer to buy or install a separate gateway appliance, USB device, PC relay or always-running local agent. The normal product is a cloud backend plus a browser dashboard that works on mobile, laptop and desktop over Wi-Fi or Ethernet.

The backend can coordinate authentication, router enrollment, capability checks, policy and status. It cannot physically intercept packets merely because a router is registered in the cloud. Traffic controls are enabled only when an existing router exposes an authenticated interface that can enforce them, or when the customer already has a compatible network path/device. Do not imply that cloud-only software can add missing router firewall, QoS or packet-capture capabilities.

## Connection and detection order

1. **Existing saved identity:** reuse a saved router only as a candidate, never as ownership proof.
2. **Browser direct discovery:** attempt only documented, permissioned local router interfaces. Mobile, laptop and desktop browsers can use this when their OS/browser, network and router allow it. Ethernet and Wi-Fi are both supported connection transports; neither guarantees browser access.
3. **Router-initiated cloud management:** where supported and editable by the owner, use customer-authorized CWMP/TR-069 or USP/TR-369 enrollment. RouterGuard's backend can receive authenticated device-initiated messages without a PC relay. The current CWMP implementation is read-only: it checks the legacy InternetGatewayDevice data model first and retries TR-181 Device identity fields when the legacy query faults or returns incomplete allowlisted identity values. This improves data-model compatibility but does not provide traffic interception or missing router controls.
4. **Vendor protocol adapter:** use a verified vendor API, TR-064, SNMP, RouterOS API, OpenWrt ubus/SSH or another documented interface only when supported on the exact model, hardware revision and firmware.
5. **Minimal guided setup:** ask only for the missing information or permission required by the selected adapter. Never request generic router passwords or unrelated details.
6. **Limited mode:** if no supported path exists, show detected network context and compatibility status, but clearly mark live router control unavailable. Never silently fall back to an unapproved PC agent or hardware gateway.

## Mobile browser access

Mobile browser access is supported when the mobile OS, browser, router and network permit a documented local interface. Some mobile browsers or OS versions may block the local secure channel. If the mobile browser cannot access the router directly and no supported router-initiated management channel is available, the portal remains usable in limited mode; live router control is unavailable. There is no PC agent, localhost bridge, extension pairing or middle-PC relay fallback.

## Ownership and authorization

- Gateway IP, ISP, SSID/BSSID, profile label, QR code and a reachable login page are discovery hints, not ownership proof.
- Ownership requires a fresh router-authenticated challenge or a separately verified owner-controlled enrollment. A manually entered model name is not proof.
- Require explicit customer consent before enrollment or any write operation. Do not replace a provider-managed ACS or credentials without authority.
- Keep account ownership, browser sessions and any device enrollment credentials separate, revocable and expiring.
- A reset, replacement, identity mismatch, firmware change that invalidates authentication, or revoked authorization requires re-verification.

## Capability rules

Evaluate each feature independently against:
1. exact model, hardware revision and firmware verification;
2. authenticated interface and data source;
3. current ownership authorization;
4. account plan entitlement;
5. explicit user approval and safe rollback for write operations.

A plan cannot unlock a feature the router does not support. Detection, identity verification, authentication and capability availability must be displayed as separate states.

## What cloud-only can and cannot do

- Cloud backend can manage accounts, enrollment, device-initiated management sessions, authorization, policy metadata and available status data.
- Router-native APIs can expose or enforce only the controls implemented by that router and firmware.
- Device blocking, per-device bandwidth limits, DNS filtering and firewall policy require a supported router-side control interface.
- Whole-network packet inspection requires a real packet/flow source in the traffic path. A cloud dashboard or CWMP connection alone is not such a source.
- If the router exposes no authenticated control path, no extra hardware/agent is allowed by the product requirement, and no supported router-initiated management channel exists, full control is technically unavailable. Explain this rather than claiming success.

## Privacy and safety

- Never guess passwords, bypass CORS/PNA/LNA protections, perform broad port scans, or flash firmware automatically.
- Keep router passwords, cookies, browsing history, device inventory and packet captures out of the cloud backend unless a separately reviewed feature has a clear necessity and explicit consent. Current design keeps local router secrets at the router/browser boundary.
- Do not expose private network details in public integration metadata.
- Never change router settings without explicit owner confirmation.
