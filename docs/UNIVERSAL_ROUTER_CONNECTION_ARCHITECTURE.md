# RouterGuard universal router connection architecture

## Product goal

When a signed-in user opens RouterGuard, make a best-effort automatic discovery of the router on the current network, verify ownership using router-side evidence, and expose only the capabilities supported by that exact model, hardware revision and firmware and allowed by the user's plan.

"Universal" means a common discovery and adapter framework across vendors; it does not mean every router exposes every capability. An old ISP modem with no usable management interface cannot be remotely controlled by software that has no supported access path.

## Components

- **Web portal:** account, plan entitlements, setup guidance, dashboard and user-approved actions.
- **Chrome extension (primary browser bridge):** permissions, network-change awareness, previously paired router profile and connection hand-off.
- **Optional local agent (fallback):** reads the operating system's active interface/default route and performs supported local discovery when browser restrictions prevent it. It is not a cloud relay and must not be required for the portal to work.
- **Router adapters:** protocol and firmware-specific implementations. Examples may include vendor HTTP APIs, TR-064, SNMP, RouterOS API, OpenWrt ubus/SSH where supported, and other documented interfaces.
- **Backend:** account authentication, plan checks, short-lived extension authorization, revocation and minimal security audit metadata. Router commands and raw network data do not pass through the backend.

## Discovery ladder

1. Reuse the last locally paired router profile if the active network fingerprint matches.
2. Ask the optional agent for the OS-selected default gateway and active interface.
3. Without the agent, use only browser-visible evidence or ask for the gateway in a compact guided setup; do not pretend Chrome can read the OS route table universally.
4. Identify a candidate from router-side information returned by a supported, non-invasive protocol.
5. Match manufacturer/model/hardware/firmware to the adapter registry.
6. If the adapter is unknown, open a short guided setup that asks only for missing fields and explains exactly where to find them in the router's original admin interface or ISP documentation.
7. Never perform broad port scans, credential guessing, CORS/PNA bypasses or router firmware flashing.

## Ownership and browser re-verification

- Gateway IP, SSID, BSSID, ISP, profile label and a reachable login page are discovery hints, not ownership proof.
- Ownership requires a fresh challenge authenticated by the router, with a stable device identity (for example a device certificate/serial identity where safely exposed) and an expiry/revocation signal.
- Store the verified router identity and authorization state separately from browser session state.
- A second browser on the same network may reuse the account-bound authorization only after a fresh router-side challenge proves the same router. It should not ask for every API field again.
- With the current privacy policy (router secrets stay local), a second browser cannot automatically receive the first browser's private key. If the adapter cannot perform a reusable router-side challenge, one-time pairing on that browser is required. Do not weaken ownership checks to avoid this.
- A changed router, reset, firmware change, identity mismatch, expired token or revoked permission must trigger re-verification.

## Optional local agent lifecycle

- The agent reads route/interface metadata and communicates with the extension over Chrome Native Messaging.
- It never uploads router passwords, cookies, browsing history, device inventory or packet captures.
- Closing its UI must not remove router authorization. The native host may run on demand; a background service is not required for basic discovery.
- A new PC or Windows reinstall requires installing the agent again and pairing that PC. Router ownership is not automatically transferred to the new PC; a router-side challenge can re-establish it.
- If the agent is missing, extension-only mode remains available but reports reduced discovery capability.

## Guided setup UX

Do not show a long generic form. Ask only for fields required by the selected adapter. For each field, show:
- field name and why it is needed;
- exact menu/page path in the router's original admin UI (only when verified for that model/firmware);
- safe example/format;
- whether the value is stored locally or server-side;
- a **Test connection** action that performs a read-only check.

Never invent a menu path for an unverified firmware. Say "not confirmed for this firmware" and request a screenshot/manual from the owner or ISP.

## Capability gating

Each capability is enabled only if all are true:
1. the adapter is verified on the exact hardware/firmware;
2. the required router interface is available and authenticated;
3. ownership is currently verified;
4. the user's plan includes the capability;
5. the operation has an explicit confirmation and rollback strategy where it changes router state.

A higher plan cannot unlock a feature that the router does not support.

## Data and credential boundaries

- Backend: password hashes, email/MFA verification material using secure storage, session/extension authorization hashes, revocation state and minimal security audit events.
- Local only: router API secrets, local network fingerprint, router identity evidence, session history, request metadata, device inventory and traffic/packet data.
- Do not send raw packets, browsing history, request URLs or router passwords to the backend.
- Router control requests are executed locally against the router, not against the RouterGuard website database.

## Technical limits

- Browser extension host permissions are permission-gated and should be requested only for the selected router origin.
- Chrome's native messaging requires an installed and registered host application. This makes the agent optional but not zero-install when fallback is needed.
- Some legacy routers have only a web UI with anti-CSRF/session workflows and no documented API; safe automation may be unavailable or require a firmware-specific adapter.
- Whole-network packet capture requires router packet/flow export or a local capture interface; it cannot be promised for every modem.
- A router may be detected but still not be controllable. Report discovery, identity, authentication and capability status as separate states.
