# Local router access and mobile fallback

RouterGuard uses a hosted dashboard, a browser-local router profile and a permission-based local connection. Desktop users may use the Chrome extension; an optional local agent is a fallback. Mobile browsers do not need the desktop extension.

## Connection modes

1. **Direct browser mode:** the browser talks to a documented router interface only when the router and browser permit the local request.
2. **Optional local-agent mode:** a paired desktop agent can provide route discovery and a narrowly scoped local bridge for a mobile browser on the same LAN. The agent must be running for this fallback.
3. **Limited mode:** if no supported local route exists, RouterGuard still provides account, plan, profile and compatibility pages but clearly reports live router control as unavailable.

## Current behavior and safety

- A saved gateway and model name are discovery hints only.
- The user may open the router's own local management page and sign in there.
- RouterGuard does not read that page's cookies, password or DOM.
- Browser same-origin, CORS and Private Network Access / Local Network Access rules may block a hosted HTTPS page from reaching a private router.
- Do not bypass browser security or send router credentials/cookies through the cloud.
- The local agent must not expose an unauthenticated LAN listener. Mobile pairing requires a short-lived single-use QR/code, strict portal-origin validation, replay protection and an authenticated browser-compatible secure channel.
- If the browser cannot establish that channel, show a guided limitation rather than weakening security.

## Ownership and agent continuity

- Physical-router ownership is account-level and separate from a browser or PC-agent installation.
- Pairing a replacement PC agent must not reset the user's plan, RouterGuard account or valid router ownership.
- The new agent receives its own revocable installation credential and must complete a fresh router-side challenge before resuming operations.
- Uninstalling/reinstalling Windows or changing PC affects only the old agent credential. It must not automatically erase the router's ownership record.
- A second browser/mobile device must independently prove the same router identity. If the adapter cannot do that, one-time re-verification is required.

## Required verification before live features

- Exact router model, hardware revision and firmware.
- Documented read-only endpoint or management protocol.
- Successful same-network request with no cloud relay.
- Confirmed device list and status semantics.
- Tested ownership challenge, stable router identity and expiry/revocation behavior.
- Browser compatibility tests on desktop and mobile.
- Safe rollback/recovery for every write operation.

## Recovery terminology

- RouterGuard profile reset: resets only local RouterGuard profile metadata.
- Undo/redo: replays a verified configuration snapshot against the same router and firmware.
- Restore saved configuration: imports a compatible previously downloaded router configuration.
- Factory reset: erases router settings and may break ISP/ONT provisioning; separate explicit action, never used as a generic recovery shortcut.
