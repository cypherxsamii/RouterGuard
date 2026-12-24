# RouterGuard mobile browser access

## Product requirement

The RouterGuard web portal must work on mobile browsers without requiring a desktop Chrome extension, PC application, localhost service, native-messaging host, pairing bridge or middle-PC relay. Mobile and desktop use the same account, server-side entitlement and router-authorization rules.

## Supported connection modes

### Mode A — direct mobile browser to router

Use only when the router exposes a documented browser-accessible management interface and the mobile OS/browser permits local-network access.

- Request access only to the exact router origin and only after the user starts setup.
- Keep router credentials at the router-origin/browser boundary; never forward them to RouterGuard account APIs.
- Run only a documented, read-only identity challenge until the exact model, hardware revision, firmware and permissions are verified.
- Respect browser Local Network Access / Private Network Access, CORS, HTTPS certificate and mixed-content protections. Never bypass these controls.

This mode is not universal. Router firmware, CORS, TLS, browser policy and mobile OS restrictions can prevent direct access.

### Mode B — router-initiated cloud management

Where supported and explicitly configured by the owner, a router may initiate an outbound authenticated management session to RouterGuard, such as CWMP/TR-069. This does not require a PC relay.

The current CWMP path:
- accepts authenticated router-initiated Inform messages;
- performs read-only device identity checks;
- tries legacy TR-098 InternetGatewayDevice fields and retries once with TR-181 Device fields if the first response faults or is incomplete;
- does not issue configuration writes, reboot commands, firmware downloads, packet capture or traffic enforcement.

A successful account login or cloud enrollment is not proof of router ownership or full network control. Exact hardware and firmware still require live validation.

### Mode C — limited portal mode

If direct browser access is blocked and no supported router-initiated channel is available, the portal remains usable for:
- account, MFA and plan management;
- local router profiles and compatibility information;
- documentation and support requests;
- browser-local profile backups and exports.

Live router control and telemetry must be shown as unavailable. Do not silently fall back to an unapproved agent, extension, local bridge or cloud relay.

## Ownership and authorization

- A gateway IP, ISP, SSID/BSSID, profile label, QR code or reachable login page is discovery context, not ownership proof.
- Require a fresh router-authenticated challenge or separately verified owner-controlled enrollment.
- Require explicit owner consent before enrollment and before every write operation.
- Keep account ownership, browser sessions and router enrollment credentials separate, revocable and expiring.
- Router reset, replacement, identity mismatch, firmware change that invalidates authentication or revoked authorization requires re-verification.
- A second browser or mobile device must authenticate independently. Do not transfer private router credentials through account sync.

## Mobile UX requirements

- Responsive layout with usable navigation and forms on narrow screens.
- Explain when browser local-network policy blocks a router interface.
- Show detected, verification-required, setup-required, unsupported and connected states distinctly.
- Ask only for information required by the selected verified adapter.
- Preserve access to the router's original admin page.
- Keep router profiles and monitoring history in browser-local storage by default; do not upload router credentials or packet content.

## Important technical limits

Mobile browsers do not expose a universal API for Wi-Fi SSID/BSSID, default gateway, arbitrary packet capture or privileged router configuration. A hosted dashboard and CWMP connection are not packet gateways. If the router has no browser-accessible interface or supported router-initiated channel, full live control is technically unavailable under the no-agent/no-extra-hardware requirement. State the limitation honestly; do not fabricate device lists, traffic or control success.
