# RouterGuard plans and feature access

RouterGuard uses cumulative tiers. Basic is free. An active Advanced activation key unlocks Basic + Advanced; an active Pro key unlocks Basic + Advanced + Pro. The highest currently active, unexpired key determines the account tier. Expired, revoked or deactivated keys do not grant access.

## Basic — Free
- Router discovery and owner-authorized connection where supported
- Router status and device inventory where verified
- Basic traffic overview from available counters
- Compatibility report and basic security notices
- Safe defaults and privacy controls

## Advanced
- Per-device allow/block and schedules
- Data quotas, expiry and gateway-enforced suspension
- Guest access and RouterGuard QR lifecycle controls
- DNS/domain policies, speed limits and supported firewall policies
- Advanced reports and role-based permissions

## Pro
- Opt-in packet capture and analysis with local retention controls
- IDS/IPS integrations
- Advanced firewall policies and owner-approved threat automation
- Secure outbound remote management and multi-network workspaces
- Advanced analytics and staged adapter/security-rule updates

## Default policy profile
- Read-only by default
- Explicit owner confirmation for configuration changes
- New-device notification enabled
- Guest access disabled by default
- Starter quota: 5 GB; starter expiry: 30 days
- On quota exhaustion: suspend access only when gateway enforcement is verified; otherwise notify only

## Entitlement and compatibility boundary
The account entitlement endpoint selects the highest active, unexpired plan. The dashboard mirrors that entitlement for plan cards and feature-page access. Router actions remain separately gated by verified hardware/firmware capability and explicit owner permission; a Pro key cannot create hardware support where none exists. Support and report requests require an authenticated, email-verified account and are sent to the fixed RouterGuard support inbox with the verified account email as Reply-To. Message contents are not stored in D1; a minimal request timestamp is stored to enforce a per-account sending cooldown. Every control depends on a verified router/gateway capability; dashboard visibility does not imply support. Never store router admin passwords in Cloudflare or accept credentials for networks the user does not own or administer.
