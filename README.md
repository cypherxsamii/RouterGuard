# RouterGuard

**Privacy-first, adaptive network monitoring and router security.**

RouterGuard is being built as a local-first platform with a web dashboard, a Windows/Linux companion agent, a secure account API, and modular router adapters. It exposes only features genuinely supported by connected hardware, firmware, management protocol and user permissions.

## Current milestone: foundation

- React + TypeScript + Vite dashboard.
- Responsive network overview and router identity profile.
- Feature compatibility matrix: available, setup needed, unsupported and not verified.
- Conservative Huawei GPON/ONT and generic router adapter profiles.
- Windows local-agent FastAPI starter, bound to `127.0.0.1`.
- Separate Cloudflare Worker API foundation using Better Auth, D1 and TOTP.
- Cloudflare Pages static deployment configuration and CI workflow.

**Important:** This is a development foundation, not a live monitoring release. Dashboard device rows are demo data. The local agent currently reports process health and cached OS neighbor information; it does not log into a router, perform active scans, capture packets or change settings. The account API is connected to the separate user and admin portals. Public signup availability is controlled by `ALLOW_PUBLIC_SIGNUP`; PR #57 enables it while preserving backend-only admin provisioning. Production readiness still depends on deployed configuration, verified Gmail delivery, and end-to-end browser tests. The D1 schema bootstrap is available but still requires owner-side Cloudflare configuration and verification.

## Privacy and safety

- Router credentials must never be sent to the dashboard or stored in Cloudflare.
- Device history, DNS logs, traffic history and PCAP are intended to remain on the user device unless explicitly exported.
- Router changes will require owner confirmation and safe rollback where possible.
- HTTPS, VPNs and encrypted DNS limit visibility; RouterGuard will not claim to decrypt encrypted content.
- Do not expose router administration ports publicly or bypass ISP restrictions.

## Development

Requirements: Node.js 20+, npm, and Python 3.10+ for the local-agent starter.

```bash
npm install
npm run dev
npm run build
```

The account API is a separate project in `worker/`; see [secure auth backend](docs/SECURE_AUTH_BACKEND.md) and [Worker instructions](worker/README.md).

See [architecture](docs/ARCHITECTURE.md), [adapter development](docs/ROUTER_ADAPTERS.md), [privacy](docs/PRIVACY.md), [Windows agent quick start](docs/WINDOWS_AGENT_QUICKSTART.md), [agent security](docs/AGENT_SECURITY.md), [Cloudflare Pages deployment](docs/DEPLOY_CLOUDFLARE_PAGES.md), and [admin activation keys and settings reset](docs/ADMIN_ACTIVATION_KEYS.md).

## Separate portals and Guest Mode

The same Vite app builds into two distinct Cloudflare Pages deployments. Set `VITE_PORTAL=user` for the user site and `VITE_PORTAL=admin` for the separate admin site. Both deployments must set `VITE_API_BASE_URL` to the Worker URL. The Worker `APP_ORIGINS` allowlist must include both exact production origins. See [portal deployment and Guest Mode](docs/PORTALS_AND_GUEST_MODE.md). Guest Mode needs no signup. Public user registration is enabled by the Worker configuration change in PR #57; every public registration receives the server-assigned `user` role. Admin accounts are provisioned separately through a trusted backend/operator process and cannot be created or promoted through public signup. Do not advertise live signup until PR #57 is merged, the Worker is deployed, and real OTP/email end-to-end tests pass.

## Brand identity

The official RouterGuard mark is stored at `public/routerguard-logo.webp` and is used by the web app and favicon. Branded verification and password-reset HTML templates are in `worker/src/email/templates.ts`. They expect the logo to be attached as an inline MIME image with Content-ID `routerguard-logo`; Gmail OAuth delivery is implemented in code but is not active until owner secrets are configured and end-to-end tests pass.

See [brand identity and email design](docs/BRAND_IDENTITY.md).

## Deployment

The initial web app is a static Vite build intended for Cloudflare Pages free-tier hosting. The API requires a separate Worker and D1 database. No paid domain or paid API is assumed. Cloudflare account authorization and deployment still require the owner. Follow the [Cloudflare backend setup runbook](docs/CLOUDFLARE_BACKEND_SETUP.md) for D1 migrations, temporary schema bootstrap, secrets, and production gates.

## Roadmap

1. Complete and verify the dashboard build.
2. Finish secure account signup, login, verified TOTP enrollment and recovery.
3. Enforce server-side roles, plan entitlements and activation-key lifecycle.
4. Verify read-only discovery for exact router model/firmware.
5. Expand vendor adapters with tests and explicit setup guides.
6. Add opt-in local telemetry, retention controls and safe capture workflows.

## License

License selection is pending. Until a license is added, standard copyright applies.
