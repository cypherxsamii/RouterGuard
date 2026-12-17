# RouterGuard plans and feature access

RouterGuard exposes three product tiers. The current dashboard prototype has Basic (Free) as the active tier; Advanced and Pro are visible but locked and link to the public GitHub support issue flow.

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

## Important implementation boundary
The current plan and default-settings screens are frontend prototypes. Browser-local defaults are not yet account-synced and do not enforce router behavior. Plan gating must be enforced server-side before paid entitlements are released. Every control depends on a verified router/gateway capability; dashboard visibility does not imply support. Never store router admin passwords in Cloudflare or accept credentials for networks the user does not own or administer.
