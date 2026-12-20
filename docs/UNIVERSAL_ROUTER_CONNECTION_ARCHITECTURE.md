# RouterGuard universal router connection architecture

## Product goal

When a signed-in user opens RouterGuard, make a best-effort automatic discovery of the router on the current network, verify ownership using router-side evidence, and expose only capabilities supported by the exact model, hardware revision and firmware and allowed by the user's plan.

"Universal" means one discovery and adapter framework across vendors, not a claim that every router exposes every capability. An old ISP modem with no usable management interface cannot be remotely controlled by software that has no supported access path.

## Components

- **Web portal:** account, plan entitlements, compact setup guidance, dashboard and user-approved actions. It must remain usable on desktop and mobile.
- **Chrome extension (desktop primary bridge):** permission-gated network discovery, network-change awareness and hand-off to local adapters. A downloaded ZIP does not auto-install; users must explicitly install it unless their browser is organization-managed.
- **Optional local agent (desktop fallback and mobile bridge):** reads the operating system's active interface/default route and performs supported local discovery when browser restrictions prevent it. It may provide a narrowly scoped local bridge to a paired mobile browser. It is not a cloud relay and must not be required for portal account/dashboard use.
- **Mobile browser:** works without a desktop extension. It tries direct local router access when the browser and router support it; otherwise it may pair with an optional PC agent on the same LAN. If neither route is supported, the portal remains usable but live router control is unavailable.
- **Router adapters:** protocol and firmware-specific implementations. Examples may include documented vendor HTTP APIs, TR-064, SNMP, RouterOS API, OpenWrt ubus/SSH where supported, and other documented interfaces.
- **Backend:** account authentication, plan checks, short-lived browser/agent authorization, revocation and minimal security audit metadata. A separate customer-managed CWMP/ACS channel can accept authenticated device-initiated Inform messages and retain only a credential hash plus minimal router identity/contact metadata. The current ACS phase is read-only and is not a traffic gateway.

## Discovery ladder

1. Reuse the last paired router profile as a candidate only; do not treat a profile or network fingerprint as ownership proof.
2. Ask the optional agent for the OS-selected default gateway and active interface where installed.
3. On mobile or extension-free browsers, use supported browser local-network access or an explicitly paired local agent; do not assume the browser can read SSID/BSSID or the default route.
4. Identify a router candidate using non-invasive, supported router-side information. If the exact integration advertises a customer-managed CWMP candidate, offer the separate ACS enrollment path after account MFA and explicit administrator confirmation.
5. Match manufacturer/model/hardware/firmware to the adapter registry.
6. If the adapter is unknown, open a short guided setup asking only for missing fields and explaining exact locations in the router's original admin interface or ISP documentation when verified.
7. Never perform broad port scans, credential guessing, CORS/PNA bypasses or router firmware flashing.

## Ownership and cross-browser re-verification

- Gateway IP, SSID, BSSID, ISP, profile label, QR pairing and a reachable login page are discovery or pairing hints, not physical-router ownership proof.
- Ownership requires a fresh challenge authenticated by the router, with a stable device identity (for example a device certificate/serial identity where safely exposed) and an expiry/revocation signal.
- Store account-level router identity authorization separately from browser-session and PC-agent installation credentials.
- A second browser on the same network may reuse the existing account-level ownership after it independently completes a fresh router-side challenge for the same identity. It should not ask for every API field again.
- A new browser cannot magically inherit another browser's local encryption key. If an adapter has no reusable router-side challenge, one-time owner re-verification/pairing is required on that browser.
- A new PC agent receives its own revocable installation credential. Pairing a replacement agent must not delete the user's account, plan, router profile or still-valid router ownership.
- Closing or uninstalling an agent, reinstalling Windows or changing PC must revoke/expire only that agent credential, not erase router ownership. A replacement agent must independently prove the same router before operations resume.
- Router reset/replacement, identity mismatch, ownership revocation, expired router-side authorization or firmware changes that invalidate the challenge require re-verification.

## Mobile browser connection modes

1. **Direct:** mobile browser talks to the router's documented local interface when browser permissions, CORS/PNA/LNA policy and firmware support allow it.
2. **Paired PC agent:** when direct access is blocked, mobile and PC must be on the same LAN; the agent must be running and the mobile browser must pair through a short-lived single-use QR/code. The agent accepts only the official portal origin, uses a browser-compatible authenticated secure channel, strict origin checks, replay protection, rate limits and narrowly allowlisted adapter operations. It must not expose unauthenticated LAN HTTP.
3. **Limited portal mode:** without extension, agent or supported direct router interface, account, plan, profile, compatibility information and local exports still work, but live router control is clearly unavailable.

Some mobile browsers or OS versions may block the local secure channel. Do not weaken security or route router credentials/packets through the cloud to work around this.

## Optional local agent lifecycle

- The agent reads route/interface metadata and communicates with the extension over Chrome Native Messaging.
- For mobile, it may additionally expose a restricted local bridge after explicit opt-in and pairing.
- It never uploads router passwords, cookies, browsing history, device inventory or packet captures.
- Closing the agent's visible window must not remove router authorization. A background service should run only after explicit opt-in; the tray/window is a status UI.
- If the service stops, mobile and desktop show "local agent unavailable"; no cloud fallback is silently enabled.
- A new PC or Windows reinstall requires installing and pairing that agent again. Existing router ownership and plan remain separate.
- If the agent is missing, extension-only or direct-browser mode remains available with reduced discovery capability.

## Guided setup UX

Do not show a long generic form. Ask only for fields required by the selected adapter. For each field, show:
- field name and why it is needed;
- exact menu/page path in the router's original admin UI, only when verified for that model/firmware;
- safe example/format;
- whether the value is stored locally or server-side;
- a **Test connection** action that performs a read-only check.

Never invent a menu path for unverified firmware. Say "not confirmed for this firmware" and request a screenshot/manual from the owner or ISP.

## Capability gating

Each capability is enabled only if all are true:
1. the adapter is verified on the exact hardware/firmware;
2. the required router interface is available and authenticated;
3. ownership is currently verified;
4. the user's plan includes the capability;
5. the operation has explicit confirmation and a tested rollback/recovery path where it changes router state.

A higher plan cannot unlock a feature the router does not support.

## Data and credential boundaries

- Backend: password hashes, email/MFA verification material using secure storage, account-level router ownership references, short-lived browser/agent authorization hashes, revocation state and minimal security audit events.
- Local only: router API secrets, local network fingerprint, router identity evidence, session history, request metadata, device inventory and traffic/packet data.
- Do not send raw packets, browsing history, request URLs or router passwords to the backend.
- Router control requests are executed locally against the router, not against the RouterGuard website database.

## Technical limits

- Browser extension host permissions are permission-gated and requested only for the selected router origin.
- Chrome Native Messaging requires an installed and registered host application. The agent is optional but not zero-install when fallback is needed.
- Some legacy routers have only a web UI with anti-CSRF/session workflows and no documented API; safe automation may be unavailable or require a firmware-specific adapter.
- Whole-network packet capture requires router packet/flow export or a supported local capture interface; it cannot be promised for every modem.
- A router may be detected but still not be controllable. Report discovery, identity, authentication and capability status separately.


## Customer-managed CWMP boundary

The CWMP/ACS path is a management-plane connection initiated outbound by the router. It can work without customer-side PC software or a separate gateway when the router has an editable TR-069 client and supports the ACS authentication method. It does not make RouterGuard sit before the router in the packet path, does not add missing router capabilities, and does not prove legal ownership solely from a serial number. The first implementation only authenticates Inform and binds the reported identity; it does not issue configuration RPCs. Do not replace an existing provider-managed ACS without authority and impact review.
