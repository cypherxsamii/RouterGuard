# Local router access and mobile behavior

RouterGuard is a hosted dashboard. Any automated router request must originate directly from the user's browser on the same local network as the selected router. There is no companion PC application, localhost agent, LAN bridge, pairing service, cloud relay or middle computer.

## Connection modes

1. **Direct browser mode:** the signed-in portal may attempt a narrowly scoped request to an owner-selected private gateway only when the router exposes a documented interface and the browser permits the request.
2. **Router management UI:** the user may open the router's own local management page and sign in there. This does not grant RouterGuard programmatic access to the page, its cookies, credentials or DOM.
3. **Limited mode:** if no supported browser-accessible route exists, RouterGuard continues to provide account, plan, profile and compatibility features while clearly reporting that live router integration is unavailable.

Desktop and mobile browsers follow the same security model. Mobile does not depend on a desktop computer or an always-running local service.

## Current behavior and safety

- A saved gateway address and model name are discovery hints only; they do not prove physical identity, ownership or live connectivity.
- RouterGuard does not read, copy, transmit or persist router passwords, router-origin cookies or management-session tokens.
- Requests must not bypass browser same-origin, CORS, Private Network Access or Local Network Access protections.
- No password guessing, hidden endpoint probing, port scanning, credential bypass or ISP-managed setting changes.
- A browser-blocked request must be reported as blocked or unavailable, not as proof that the router is offline.
- The Worker may coordinate account entitlements and narrowly scoped action policy, but it is not a network tunnel and cannot join the user's Wi-Fi.
- Unsupported firmware remains unsupported; no simulated device inventory, traffic counters or router controls may be shown as live data.

## Required verification before live features

- Exact router model, hardware revision and firmware from authenticated router-side evidence.
- Documented read-only endpoint or owner-enabled management protocol.
- Successful same-network request made directly by the user's browser, with no cloud relay.
- Verified response semantics for every displayed status, interface or connected-client field.
- Independent router identity and router-side authorization evidence; browser profile metadata alone is insufficient.
- Browser compatibility tests on supported desktop and mobile browsers.
- A safe, tested recovery path before any future write operation.

## Recovery terminology

- RouterGuard profile reset: resets only RouterGuard profile metadata.
- Undo/redo: replays a verified configuration snapshot against the same router and firmware.
- Restore saved configuration: imports a compatible previously downloaded router configuration.
- Factory reset: erases router settings and may break ISP/ONT provisioning; it is a separate explicit action and is not a generic recovery shortcut.

## Retired architecture

The former optional local-agent and localhost-bridge concepts are retired and are not supported product paths. Do not add installation instructions, pairing codes, localhost ports, background services or PC relay requirements. If a router cannot be accessed safely from the browser, show the limitation and leave its automated capabilities disabled.
