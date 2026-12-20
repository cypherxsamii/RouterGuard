# RouterGuard Chrome Connector (foundation)

This is the free, unpacked/ZIP-distributable Manifest V3 extension foundation. It is intentionally permission-limited and does not yet log in to routers or execute router commands.

## What it does now

- Checks for the optional Windows/Linux/macOS native messaging host named `com.routerguard.agent` when Chrome starts and approximately once per minute.
- Requests only a local network context from that agent: default gateway, local interface address, interface label and an opaque local network fingerprint.
- Keeps that discovery result in `chrome.storage.local`.
- Does not send router passwords, cookies, browsing history, device inventory or packet data to the RouterGuard backend.
- Does not scan subnets, ports or neighboring devices.
- Does not treat a gateway address or reachable login page as ownership proof.

## Important current limitation

Chrome extension APIs do not provide a universal, cross-platform way to read the operating system's default gateway or identify every router. Therefore the extension alone cannot guarantee discovery on every PC/network. The optional local agent is the reliable source for OS route-table discovery. If it is absent, the extension must report discovery as limited rather than invent a gateway.

The native messaging host is a protocol boundary only; the actual agent executable and signed installer are a later implementation task. Until that is built and installed, the extension reports the agent as unavailable.

## Planned connection sequence

1. Read local route context from the optional agent (or use a previously authorized local router profile).
2. Identify a router candidate using non-invasive local evidence.
3. Match a firmware-specific adapter from the compatibility registry.
4. Request exact-origin permission only when the user enables a router integration.
5. Run a read-only, firmware-specific authenticated challenge.
6. Bind successful ownership proof to a stable router identity and a revocable RouterGuard authorization record.
7. Enable only plan-entitled, tested capabilities. Keep unsupported capabilities unavailable.

## Second browser / device behavior

A second browser can reuse the account's existing RouterGuard authorization only when it can independently prove the same router identity. A new browser cannot magically inherit a password or local encryption key from another browser. With local-only credential storage, the new browser must complete the adapter's supported router-side challenge or be paired once. If a specific router has no reusable challenge/token mechanism, re-authorization is required; RouterGuard must not claim ownership from the network name or IP alone.

## Optional local agent lifecycle

- Closing the agent window must not delete router ownership or the browser's local saved profile.
- The extension shows the agent as unavailable and retries discovery later.
- Reinstalling Windows or changing PC requires reinstalling/re-pairing the agent on that PC.
- Changing PC does not transfer the old PC's local secrets. Router-side authorization remains valid only if its own expiry/revocation policy says so.
- The agent is a local helper, not a cloud relay. Router commands stay on the local network.

## Install for development

1. Open `chrome://extensions`.
2. Enable Developer mode.
3. Select **Load unpacked** and choose this `extension` folder.
4. The extension can be packaged as a ZIP for direct distribution; users must extract it and use **Load unpacked**. This avoids the Chrome Web Store fee.

No paid APIs, hosting, subscriptions or external services are required by this extension scaffold.
