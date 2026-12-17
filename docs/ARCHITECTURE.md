# RouterGuard architecture

- Local-first: device inventory, PCAP, DNS and traffic history stay on the user's machine by default.
- Capability states are available, requires_setup, unsupported and unknown. Unknown never means supported.
- Read-only first. Write/control actions require preview, owner confirmation and rollback/backup where possible.
- No router passwords in the dashboard or cloud database.
- HTTPS, VPNs and encrypted DNS limit visibility; no decrypted-content inspection claims.

Components: React dashboard, Windows/Linux local agent, model/firmware adapter registry. Initial Cloudflare Pages deployment is static only; no telemetry or secrets uploaded.

Basic: status/clients/counters where supported. Advanced: DNS logs/restrictions/reports where supported. Gateway: packet capture, quotas, IDS/IPS only with suitable gateway/capture point and permissions.

Before remote pairing implement per-installation keys, short-lived pairing codes, authenticated outbound-only relay, replay protection, rate limits, origin validation and revocation. Never expose router admin ports publicly.
