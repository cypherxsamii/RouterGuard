# RouterGuard

**Privacy-first, local-network router monitoring and security.**

RouterGuard is a hosted web dashboard with router-specific profiles and modular vendor integrations. The browser can open an owner-selected private gateway directly. An explicitly owner-configured, router-initiated CWMP/ACS channel is also available for authenticated read-only router telemetry; it is not a traffic proxy or general-purpose remote router tunnel. Arbitrary remote IP/port access, cloud traffic relay and a middle-PC agent are out of scope.

## Current implementation status

- React + TypeScript + Vite user and admin portals.
- Cloudflare Worker account API with email verification, password authentication, TOTP MFA, account controls and server-enforced activation-key entitlements.
- Admin key management supports one-time plaintext display, SHA-256-at-rest keys, expiry, activation counts, CWMP router allowances, revocation/reopening and bounded audit history.
- Basic / Advanced / Pro entitlement foundation and server-side activation-key validation.
- Router identity profiles are stored in the current browser; private RFC1918 IPv4 and IPv6 ULA gateway addresses are accepted, while public, loopback, link-local and zone-scoped targets are rejected.
- Local router management page can be opened using a validated private gateway address.
- Compatibility states distinguish available, setup needed, unsupported and not verified.
- Customer-managed TR-069/CWMP supports authenticated Inform identity checks and bounded read-only DeviceInfo polling. It tries legacy TR-098 paths and falls back to TR-181 Device paths when the legacy response faults or required identity fields are incomplete.
- The authenticated CWMP telemetry pipeline includes connected-host inventory (TR-181 and bounded TR-098 fallback), TR-181 Ethernet interface counters/rates, and Wi-Fi inventory counts (TR-181 with TR-098 count fallback). The Devices and Live Traffic dashboard pages display profile-scoped snapshots only when the authenticated identity evidence is fresh. No illustrative device rows are used.
- Capability preflight requires exact model, independently tested firmware and hardware revision, verified adapter status and an available feature. Missing or stale evidence fails closed.
- The backend command endpoint is an authorization preflight only. It does not mean a router command was sent or executed.
- Windows/Linux local-agent implementation has been removed. No localhost agent or middle-PC relay is required.

**Release limitation:** the code contains the read-only CWMP telemetry path, but that is not proof that the latest code is deployed or that a particular router/firmware works end-to-end. Production deployment and real-device validation are separate release gates. Until the exact router completes the practical validation checklist, treat its integration as unverified. Do not claim universal router compatibility.

## Local-network and privacy rules

- Only the router associated with the current local network may be configured.
- A new router receives a separate profile; router-specific settings must never overwrite global RouterGuard defaults or another router's profile.
- Router credentials and router session cookies must remain in the router's own browser origin/session. They must not be sent to the RouterGuard cloud API, D1 or application local storage.
- No arbitrary remote router access, cloud traffic relay, exposed customer-router management port, PC application, localhost service or companion agent. Owner-configured CWMP is an outbound device-to-ACS management channel and does not carry internet traffic.
- Device inventory, traffic history, DNS history and packet captures are not uploaded to D1.
- HTTPS, VPNs and encrypted DNS limit visibility; RouterGuard will not claim to decrypt encrypted content.
- All write operations must require owner confirmation, a verified adapter, a pre-change backup where supported and an audit record.
- Factory reset is distinct from restoring a saved configuration and can interrupt ISP/ONT provisioning. It must never be silently scheduled.

## Browser and CWMP boundaries

The Cloudflare Worker cannot directly reach into a customer's private LAN. A hosted HTTPS page cannot read another origin's router cookies or bypass browser same-origin/CORS/Local Network Access protections. The CWMP route works only when the router itself is configured by its owner to initiate an outbound connection to the ACS. It is not an internet traffic tunnel. If the router/ISP does not permit owner-managed CWMP/ACS configuration, this path cannot be used on that device without an alternative supported integration.

Traffic counters are interface totals, not per-device attribution or packet-level visibility. Wi-Fi inventory exposes counts only; it does not connect to Wi-Fi, change SSIDs/passwords or configure radios. Unsupported firmware must be labelled unsupported/not verified rather than simulated.

## Development

Requirements: Node.js 20+ and npm.

```bash
npm install
npm run dev
npm test
npm run build
```

The account API is in `worker/`; see [secure auth backend](docs/SECURE_AUTH_BACKEND.md), [Worker instructions](worker/README.md), [architecture](docs/ARCHITECTURE.md), [router local access](docs/LOCAL_ROUTER_ACCESS.md), [adapter development](docs/ROUTER_ADAPTERS.md), [Huawei HG8546M validation](docs/HUAWEI_HG8546M_VALIDATION.md), and [CWMP practical test checklist](docs/CWMP_PRACTICAL_TEST_CHECKLIST.md).

## Account access and releases

The user-facing website supports email-verified registration, login, authenticator-based two-step verification, profile updates, password changes and security notifications. Privileged accounts are provisioned by an operator. Admin-generated activation keys unlock account entitlements. The Update Center separates public stable and pre-release release notes; the tag-based GitHub release workflow validates builds/tests and publishes release metadata, but does not deploy Cloudflare or auto-install updates.

The production website uses its production API only on its exact production hostname. Preview and other hosts fail closed unless explicitly configured with a dedicated non-production API.

## Deployment

The web app is a static Vite build for Cloudflare Pages. The account API uses the existing Cloudflare Worker and D1 database. No paid domain or paid API is assumed. Production deployments, D1 migrations and secret changes require owner approval.

## Roadmap

1. Deploy the latest reviewed release to the intended production environment after owner authorization.
2. Complete a real owner-authorized CWMP enrollment and verify fresh identity, DeviceInfo, connected hosts, Ethernet counters and Wi-Fi inventory on the exact router firmware.
3. Add browser-local history and export controls only after retention and privacy behavior are verified.
4. Implement router-specific write controls only after an exact model/firmware adapter, router-side authorization, owner confirmation, backup/recovery, audit and real-device tests.
5. Expand other vendor/firmware adapters with independent capability tests.
