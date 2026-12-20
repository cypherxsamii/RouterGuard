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
