# RouterGuard mobile browser access

## Goal

The RouterGuard portal must remain usable on mobile browsers even when the browser cannot install the RouterGuard Chrome extension. Mobile users must not be forced through the desktop extension flow. The same account, router ownership record and plan entitlement model apply on desktop and mobile.

## Mobile connection modes

### Mode A — direct mobile browser to router

Use only when the router exposes a documented browser-accessible management interface and the mobile browser permits local-network access. The portal requests permission for the exact router origin, then the firmware-specific adapter performs a read-only ownership challenge before enabling features.

This mode is not universal. Router CORS, HTTPS certificate errors, browser Local Network Access / Private Network Access restrictions, router login design and old firmware can prevent it.

### Mode B — optional paired PC agent as local bridge

If direct mobile access is blocked, the user may use the optional RouterGuard PC agent as a local bridge:

1. The PC and mobile device must be on the same local network as the router.
2. The PC agent must be installed, running and paired with the RouterGuard account.
3. The agent creates a short-lived, single-use pairing QR/code for the mobile browser.
4. The mobile browser opens the RouterGuard portal and pairs to the agent using a narrowly scoped, expiring local session.
5. The agent only accepts requests from the official portal origin, requires explicit local-network permission where the browser supports it, and allows only registered router adapter operations.
6. Router commands are sent from the PC to the router over the local network. They are not proxied through the RouterGuard cloud.
7. The mobile browser still needs a fresh router-side ownership challenge; QR pairing proves access to the paired agent, not ownership of the physical router.

The agent must not expose an unauthenticated HTTP listener to the LAN. The implementation must use a browser-compatible authenticated secure channel, strict origin validation, replay protection, short-lived pairing secrets, rate limits, and a local firewall rule. If a browser cannot establish that secure channel, show a guided limitation instead of weakening security.

### Mode C — no extension and no agent

The portal still provides account, plan, router profile, compatibility results, documentation and local export/import. It must clearly state that live router control is unavailable in this mode. It must not pretend that public IP, network name, manually entered gateway or an account profile proves physical ownership.

## Ownership and continuity

Router ownership is an account-level router identity authorization, separate from a browser installation or PC-agent pairing.

- A new PC/agent pairing must not delete the user's existing RouterGuard account, plan, router profile, or valid router ownership record.
- Pairing a new agent grants that installation a separate revocable device credential.
- Replacing a PC or reinstalling Windows revokes or expires the old agent credential, not the router ownership record.
- After the new agent pairs, it must perform a fresh router-side challenge and confirm the same stable router identity before resuming router operations.
- A second browser/mobile device can reuse the existing account-level ownership only after independently completing that challenge. It must not need the old browser's local encryption key.
- If the router does not support a reusable authenticated challenge or stable identity, a one-time owner re-verification is required on that device. This is a router limitation, not a plan downgrade.
- Router reset, replacement, identity mismatch, firmware change that invalidates the challenge, ownership revocation or expired router-side authorization requires re-verification.

## Mobile UX requirements

- Responsive, compact layout; no long generic manual form.
- First try supported automatic discovery.
- Show one clear state: detected, ownership verification required, paired agent available, setup needed, unsupported, or connected.
- Ask only for fields missing from the selected adapter.
- Give verified menu paths for the exact model/firmware only. Never invent a path.
- Offer a QR pairing flow when an agent is available.
- Keep feature access gated by both the router's tested capability and the user's active plan.
- Keep local network data and router secrets on the user's device/agent; do not send them to the backend.
- Always preserve access to the router's original admin page.

## PC agent lifecycle and browser-window behavior

- Closing the agent's visible window must not erase account-level router ownership or profile data.
- The agent should run as an explicit background service only after the user opts in; the tray/window is only a status UI.
- If the service stops, mobile and desktop show "local agent unavailable"; no cloud fallback is silently enabled.
- New PC or Windows reinstall requires installing and pairing that agent again.
- A new agent is a new device credential. It does not overwrite other valid agents unless the user explicitly revokes them or a device limit requires replacement.
- A changed public IP, ISP address or PC hostname must not by itself invalidate router ownership.
- A changed router identity or router-side challenge must invalidate stale ownership.

## Important technical limits

No browser-only website can guarantee universal mobile router control. Mobile browsers do not expose a universal API for Wi-Fi SSID/BSSID, default gateway, arbitrary packet capture or privileged router configuration. The optional agent can supply local route information and act as a local bridge, but it must be running and reachable. Some mobile browsers or OS network policies may still block a local secure channel. If so, the portal must report reduced capability and offer supported manual router setup; it must never silently route router credentials or packets through the cloud.

A Chrome extension ZIP does not auto-install into a normal browser. Desktop users must explicitly install it (for example, Load unpacked from an extracted ZIP) unless an organization manages browser installation policies. Mobile Chrome generally does not support installing desktop Chrome extensions. Mobile support therefore cannot depend on the extension.
