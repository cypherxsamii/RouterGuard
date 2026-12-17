# RouterGuard

**Privacy-first, adaptive network monitoring and router security.**

RouterGuard is being built as a local-first platform with a web dashboard, a Windows/Linux companion agent, and modular router adapters. It exposes only features genuinely supported by connected hardware, firmware, management protocol and user permissions.

## Current milestone: foundation

- React + TypeScript + Vite dashboard.
- Responsive network overview and router identity profile.
- Feature compatibility matrix: available, setup needed, unsupported and not verified.
- Conservative Huawei GPON/ONT and generic router adapter profiles.
- Windows local-agent FastAPI starter, bound to `127.0.0.1`.
- Cloudflare Pages static deployment configuration and CI workflow.

**Important:** This is a development foundation, not a live monitoring release. Dashboard device rows are demo data. The agent currently reports process health only; it does not log into a router, scan the network, capture packets or change settings.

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

See [architecture](docs/ARCHITECTURE.md), [adapter development](docs/ROUTER_ADAPTERS.md), [privacy](docs/PRIVACY.md), [Windows agent quick start](docs/WINDOWS_AGENT_QUICKSTART.md), [agent security](docs/AGENT_SECURITY.md), [Cloudflare Pages deployment](docs/DEPLOY_CLOUDFLARE_PAGES.md), and [admin activation keys and settings reset](docs/ADMIN_ACTIVATION_KEYS.md).

## Deployment

The initial web app is a static Vite build intended for Cloudflare Pages free-tier hosting. No custom domain, D1 database, telemetry service or paid API is required for this milestone. Deployment is not yet configured.

## Roadmap

1. Complete and verify the dashboard build.
2. Add authenticated local-agent pairing with short-lived sessions.
3. Verify read-only discovery for exact router model/firmware.
4. Expand vendor adapters with tests and explicit setup guides.
5. Add opt-in local telemetry, retention controls and safe capture workflows.
6. Add optional Cloudflare deployment without uploading private network data.

## License

License selection is pending. Until a license is added, standard copyright applies.
