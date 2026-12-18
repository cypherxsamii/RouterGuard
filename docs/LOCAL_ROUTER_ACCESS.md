# Local router access (no companion agent)

RouterGuard uses the hosted dashboard and a browser-local router profile. There is no Windows/Linux agent, localhost service, pairing code, cloud relay or remote-router access.

## Current behavior

1. The user enters the local private gateway address and router identity in the RouterGuard profile.
2. The profile is saved in the current browser only.
3. The user may open the router's own local management page in another tab and sign in there.
4. RouterGuard does not read that page's cookies, password or DOM. It does not claim that opening the tab created a monitoring connection.

## Why direct control is not automatic

The router page and RouterGuard are different web origins. Browser same-origin policy prevents one site from reading another site's cookies and page contents. CORS and Private Network Access rules can also block requests from a hosted HTTPS site to a private HTTP router. These are browser security boundaries, not a missing password or a toggle.

A genuine browser-only adapter is possible only if the router firmware exposes a supported local interface that the browser is permitted to call safely. Do not bypass browser protections or send router credentials/cookies through the cloud. If the firmware does not expose such an interface, report automated control as unsupported.

## Required verification before live features

- Exact router model, hardware revision and firmware.
- Read-only endpoint or documented management protocol.
- Successful same-network request from the browser with no cloud relay.
- Confirmed device list and status semantics.
- Backup/export format and compatibility checks before restore.
- Tested reboot behavior and router-side scheduler support before scheduling.
- No write feature marked available until an owner-confirmed test succeeds.

## Recovery terminology

- RouterGuard profile reset: resets only local RouterGuard profile metadata.
- Undo/redo: replays a verified configuration snapshot against the same router and firmware.
- Restore saved configuration: imports a compatible previously downloaded router configuration.
- Factory reset: erases router settings and may break ISP/ONT provisioning; separate explicit action, never used as a generic recovery shortcut.
