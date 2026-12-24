# RouterGuard

**Privacy-first, local-network router monitoring and security.**

RouterGuard is a hosted web dashboard for the user's network, with router-specific profiles and modular vendor integrations. Direct browser access is limited to a user-selected private gateway (RFC1918 IPv4 or ULA IPv6). An explicitly owner-configured router-initiated CWMP/ACS channel is also available for read-only identity metadata; it is not a traffic proxy or general-purpose remote router tunnel. Arbitrary remote IP/port access, cloud traffic relay and a middle-PC agent are out of scope.

## Current implementation status

- React + TypeScript + Vite user and admin portals.
- Cloudflare Worker account API with email verification, password authentication, TOTP MFA, account controls and server-enforced activation-key entitlements.
- Admin key management supports one-time plaintext display, SHA-256-at-rest keys, expiry, activation counts, CWMP router allowances, revocation/reopening and a bounded audit history for key, account and email-delivery actions.
- Basic / Advanced / Pro entitlement foundation and server-side activation-key validation.
- Router identity profile stored in the current browser; private RFC1918 IPv4 and IPv6 ULA gateway addresses are accepted, while public, loopback, link-local and zone-scoped targets are rejected.
- Local router management page can be opened using a validated private gateway address.
- Compatibility states distinguish available, setup needed, unsupported and not verified.
- Customer-managed TR-069/CWMP supports authenticated Inform and bounded read-only DeviceInfo polling. It tries legacy TR-098 paths and falls back once to TR-181 Device paths when the response faults or required identity fields are incomplete. The portal shows the current RPC progress and allowlisted DeviceInfo; exact model/firmware compatibility remains unverified.
- CWMP router allowances are enforced server-side for active/pending enrollments. Duplicate active serials for the same account/manufacturer/product class are rejected; browser-only profile metadata is not counted as a verified router.
- Backend-authorized browser execution policy foundation: account/backend checks coordinate narrowly scoped portal actions; only the browser can attempt local router requests, and no router credentials or cookies are sent to the Worker.
- Illustrative device rows and the Windows/Linux local-agent implementation have been removed.

**This is not yet a live router-monitoring release.** The current router profile is metadata only. Opening a router's own management page does not grant RouterGuard permission to read or change its settings. No connected-device inventory, traffic counters, packet capture, router configuration changes, reboot schedule or recovery operation is claimed as live until a model/firmware integration has been implemented and tested end-to-end.

## Local-network and privacy rules

- Only the router associated with the current local network may be configured.
- A new router receives a separate profile; router-specific settings must never overwrite global RouterGuard defaults or another router's profile.
- Router credentials and router session cookies must remain in the router's own browser origin/session. They must not be sent to the RouterGuard cloud API, D1 or application local storage.
- No arbitrary remote router access, cloud traffic relay, exposed customer-router management port, PC application, localhost service or companion agent. Owner-configured CWMP is an outbound device-to-ACS management channel and does not carry internet traffic.
- Device inventory, traffic history, DNS history and packet captures are not uploaded to D1.
- HTTPS, VPNs and encrypted DNS limit visibility; RouterGuard will not claim to decrypt encrypted content.
- All write operations must require owner confirmation, a verified adapter, a pre-change backup where supported and an audit record.
- Factory reset is distinct from restoring a saved configuration and can interrupt ISP/ONT provisioning. It must never be silently scheduled.

## Browser integration limitation

The Cloudflare Worker coordinates account authorization, plan checks, action policy and audit metadata; it does not join the user's Wi-Fi or route traffic to the home router. The signed-in portal/browser must make any local router request directly on the user's current LAN. A hosted HTTPS page cannot read another origin's router cookies or bypass browser same-origin/CORS/Local Network Access protections. Automated monitoring and configuration therefore require a router-supported interface that the browser can access safely (for example, an explicitly CORS-enabled local API) and a verified adapter. No Windows/Linux agent, localhost relay or cloud router proxy is used. Unsupported firmware must be labelled unsupported rather than simulated. See [backend-authorized browser execution](docs/BACKEND_BROWSER_ROUTER_EXECUTION.md).

## Development

Requirements: Node.js 20+ and npm.

```bash
npm install
npm run dev
npm test
npm run build
```

The account API is in `worker/`; see [secure auth backend](docs/SECURE_AUTH_BACKEND.md) and [Worker instructions](worker/README.md). See [architecture](docs/ARCHITECTURE.md), [router local access](docs/LOCAL_ROUTER_ACCESS.md), [adapter development](docs/ROUTER_ADAPTERS.md), [Huawei HG8546M validation](docs/HUAWEI_HG8546M_VALIDATION.md), [privacy](docs/PRIVACY.md), and [Cloudflare Pages deployment](docs/DEPLOY_CLOUDFLARE_PAGES.md).

## Account access and releases

The user-facing website supports email-verified registration, login, authenticator-based two-step verification, profile updates, password changes and security notifications. Privileged accounts are provisioned by an operator. Admin-generated activation keys unlock account entitlements. The Update Center separates public stable and pre-release release notes; the tag-based GitHub release workflow validates builds/tests and publishes release metadata, but does not deploy Cloudflare or auto-install updates.

The production website uses its production API only on its exact production hostname. Preview and other hosts fail closed unless explicitly configured with a dedicated non-production API.

## Deployment

The web app is a static Vite build for Cloudflare Pages. The account API uses the existing Cloudflare Worker and D1 database. No paid domain or paid API is assumed. Production deployments, D1 migrations and secret changes require owner approval.

## Roadmap

1. Verify local router access and exact Huawei HG8546M firmware capabilities.
2. Implement and test a read-only Huawei adapter before showing live devices or counters.
3. Add router-specific configuration snapshots, undo/redo and safe restore only where the firmware supports export/import.
4. Add owner-confirmed reboot and schedule controls only where the router exposes a verified local action/scheduler.
5. Expand other vendor/firmware adapters with capability tests.
6. Extend activation keys with per-feature entitlements; the current router allowance is enforced for CWMP enrollments only, not browser-only profiles.
