# Network session isolation and authorization gate

RouterGuard must not treat a saved profile, signed-in RouterGuard account, or reachable private gateway as permission to view a physical Wi-Fi network. Live session data is exposed only while the UI receives a current authorization signal from a future verified router adapter.

## Authorization signal contract

The session boundary accepts an adapter signal containing:
- `status: "authorized"`
- stable physical `routerIdentity` supplied by the verified router interface (not a user-entered model name)
- unique `sessionId` that changes when router-side authorization changes
- exact private `gateway`
- `verifiedAt` and `expiresAt` timestamps

The boundary rejects missing, expired, future-dated, or gateway-mismatched signals. A changed physical router identity or authorization session starts a new empty session. If authorization is absent or ends, the active session is locked and its records are offered for local export or discard before clearing.

**This is an application contract, not a security proof by itself.** A real adapter must derive the signal from successful authentication to the router's supported management API and revalidate it after reconnect/focus. It must not construct the signal from profile selection, a public IP, gateway reachability, or a RouterGuard login. The current registry has no verified runtime adapter; therefore App does not pass an authorization signal and the UI remains fail-closed with no active network data. No live monitoring is claimed.

## Local data contract

- The active session is stored in browser local storage under one active-session key.
- Records are scoped to profile ID, gateway, physical router identity and authorization-session ID.
- Supported record categories are device snapshots, traffic samples, DNS events, security events and packet metadata.
- Records are bounded in size and count. Sensitive fields such as passwords, tokens, cookies, credentials, API keys and raw packet payloads are rejected.
- Export is a user-initiated local JSON download; it is not uploaded.
- An exported archive is never automatically loaded into another router session.

## Wi-Fi and shared settings limits

Standard browser pages do not expose trusted SSID/BSSID or prove physical Wi-Fi association. A future adapter must validate actual router authentication and session loss. A password change that revokes router authorization must make the adapter signal unauthorized; RouterGuard login must not preserve access.

The local archive is per browser/user, not shared router truth. Shared live settings across independently authorized users must come from the same physical router's supported authenticated management interface. No owner/admin hierarchy inside RouterGuard is introduced by this session gate.

Packet metadata is metadata only. Raw packet capture is not implemented. Huawei HG8546M firmware remains unverified.
