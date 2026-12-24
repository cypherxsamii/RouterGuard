# Backend-authorized browser router execution

## Intended request path

1. The user signs in to RouterGuard. The Cloudflare Worker validates the account session, account status, plan entitlement and operation policy.
2. The backend authorizes a narrowly scoped command intent for one saved router profile, one explicitly selected private gateway, one registered adapter and one operation.
3. The portal/browser performs the local-network request directly to that gateway. The Worker does not connect to the home Wi-Fi, route packets, proxy router requests or receive router passwords/cookies.
4. The browser returns only a minimized, validated result to the backend. The backend records an operation audit event and the portal renders the result.
5. Every write operation requires an explicit owner confirmation, a verified exact-model/firmware capability and a tested rollback/recovery path.

## Important boundary

This architecture makes the backend the account/security/policy coordinator; it does not make a Cloudflare Worker a member of the user's private LAN. Browser-to-router requests remain subject to browser Local Network Access / Private Network Access, same-origin and CORS enforcement, router TLS behavior, and the router's own authentication. RouterGuard must not bypass these controls. If a router does not expose a browser-accessible supported interface, the portal must report that automated access is unavailable; backend code cannot manufacture that access.

## Command policy foundation

`worker/src/router-command-policy.mjs` is a pure deny-by-default policy helper. It restricts requests to an action allowlist, RFC1918 IPv4 or IPv6 Unique Local Address (ULA) gateways, registered integration identifiers, plan levels and verified adapter/capability evidence. Write actions additionally require owner confirmation and recovery readiness. Unknown request fields are rejected. The only additional accepted field is a short-lived signed profile attestation; router passwords, router cookies and router API tokens remain forbidden.

`POST /api/router/commands/authorize` is the authenticated Worker preflight endpoint. It validates the verified user session and account status, loads the active plan from D1 (never from client input), resolves the integration and capability against the server registry, and returns a decision. A successful decision would only authorize the portal to attempt a direct browser-to-router request; it does not execute or proxy that request. The portal first calls `POST /api/router/profiles/attest`. The Worker issues a 15-minute HMAC-signed claim bound to the verified account ID, browser-local profile ID, private gateway and registered integration. The authorize endpoint verifies that claim against the signed-in account and exact request. This proves which RouterGuard account attested to the local profile metadata; it does not prove the physical router identity, router login, or control permission. The profile metadata remains in browser storage; no router-profile table or D1 migration is added.

This endpoint is a policy preflight, not a live router adapter or an endpoint that can execute router operations. The current Huawei HG8546M integration remains unverified; therefore no live device inventory, traffic counters or configuration changes may be advertised until exact firmware behavior is tested from the portal and the adapter is verified.

## Privacy and safety

- Router passwords and router-origin cookies never enter Worker requests, D1, logs or command tickets.
- Only the browser makes local router requests.
- The backend stores account/entitlement/audit metadata, not packet captures or continuous local-network history.
- Do not send raw LAN device data to the backend by default; keep it in browser-local storage and offer explicit export.
- A public-IP/ASN lookup is not router authentication or proof of ISP identity.
- No subnet scanning, credential guessing, open-port exposure, cloud relay or local agent is part of this design.


## Customer-managed CWMP management channel

A second, separate management path is available for candidate routers with an editable TR-069/CWMP client. After account authentication, MFA and explicit router-administrator confirmation, RouterGuard issues a unique per-router ACS credential. The router initiates HTTPS to the Worker ACS endpoint and sends a CWMP Inform. The Worker stores only the credential hash and minimal device identity/last-contact metadata, then returns the matching InformResponse. Credentials can be revoked by the account owner.

This channel is not a Worker-to-LAN proxy and is not a data-plane gateway. After an authenticated Inform, the current implementation queues one bounded read-only `GetParameterValues` request for manufacturer, model, hardware version, software version and uptime. It tries TR-098 `InternetGatewayDevice.DeviceInfo` paths first and retries once with TR-181 `Device.DeviceInfo` paths after a fault or incomplete identity response. RPC IDs, five-minute timeouts, enrollment expiry and revocation are enforced; only allowlisted values are stored. It sends no `SetParameterValues`, `Reboot`, `Download` or other configuration/write RPC. It does not capture packets, enumerate connected devices, collect traffic counters or automatically enforce traffic policies. Those capabilities require separately verified TR-069 data-model parameters or a supported traffic-path integration. The exact Huawei HG8546M firmware remains a candidate, not verified.
