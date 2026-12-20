# Network session isolation and local export

RouterGuard keeps the currently active monitoring session scoped to one selected local router profile and its private gateway. A profile switch replaces the active session with a new empty session; records from the previous profile are not automatically loaded into the new profile.

## Local data contract

- The active session is stored in browser local storage under a single active-session key.
- Every record append must match the active profile ID and gateway exactly.
- Supported record categories are device snapshots, traffic samples, DNS events, security events and packet metadata.
- Records are bounded in size and count. Sensitive fields such as passwords, tokens, cookies, credentials, API keys and raw packet payloads are rejected.
- The user can explicitly export a non-empty session as a JSON file. Export is local and is not uploaded to RouterGuard servers.
- An exported archive is not automatically imported or displayed when another profile is selected.

## Important limits

This feature is a profile/session isolation foundation, not proof of current Wi-Fi association. Standard browser pages do not expose the connected SSID/BSSID or a trusted Wi-Fi identity. Selecting a saved profile, reaching a private gateway, or seeing a router management page does not prove that the browser is currently associated with that router's Wi-Fi or authenticated to its management API.

Automatic Wi-Fi disconnect detection and save-before-disconnect must be driven by a future verified browser-to-router adapter/session signal. No such adapter currently supplies live telemetry to this store. The UI therefore reports zero records until verified telemetry is actually provided; it does not create sample traffic, device inventory or packet captures.

Packet metadata is metadata only. Raw packet capture is not implemented by this change and must not be represented as available.

## Shared router settings

The local session archive is per browser and per RouterGuard user. It is not the shared source of truth for a physical router. Shared live settings across multiple authorized users must be read from the same physical router through its supported authenticated management interface. A browser-local profile attestation is not router authentication or proof of router ownership.
