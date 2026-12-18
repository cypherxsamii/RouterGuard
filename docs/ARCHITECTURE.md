# RouterGuard architecture

## Core rules

- Hosted web dashboard; the monitored router must be on the user's current local network.
- Remote router monitoring/control is out of scope.
- No Windows/Linux companion agent, localhost daemon, pairing code or cloud relay.
- Router profiles are isolated by router identity and browser-local profile. Global RouterGuard defaults are separate.
- Capability states are available, requires_setup, unsupported and unknown. Unknown never means supported.
- Read-only first. Every write action requires owner confirmation, verified firmware support and a recoverable backup where possible.
- Router credentials and router-origin cookies are never sent to RouterGuard cloud services or stored in D1/browser app storage.
- Device history, DNS logs, traffic history and PCAP remain local unless the user explicitly exports them.
- HTTPS, VPNs and encrypted DNS limit visibility; no decrypted-content inspection claims.

## Components

React dashboard and admin portal, Cloudflare Worker account API, existing D1 account/entitlement storage, and a modular router-adapter registry. The router adapter must run only through a verified same-network interface available to the browser. The dashboard may open the router's own management UI, but this is not equivalent to an authenticated programmatic integration.

## Browser security boundary

The router management page is a different origin from RouterGuard. Browser same-origin policy prevents RouterGuard JavaScript from reading router cookies or DOM. CORS and Private Network Access controls may also block direct requests. Do not bypass these protections, scrape credentials, or proxy router sessions through the cloud. If a firmware cannot provide a safe browser-accessible local API, mark automated integration unsupported; do not reintroduce the retired agent without explicit product approval.

## Router configuration lifecycle

Each router profile must have its own immutable identity, capability report, configuration snapshots and change history. A snapshot must be tied to the exact router and firmware. Undo/redo applies only to a verified snapshot on that same router. Full recovery means restoring a compatible saved configuration file; it is not the same as factory reset. Factory reset can destroy ISP/ONT provisioning and is a separately guarded action.

## Entitlements

Basic, Advanced and Pro are checked server-side for every protected API action. Activation keys must be admin-generated, hashed at rest, revocable and bounded by expiry, activation count, router count, quota and feature scope. Hiding a control in the UI is not authorization.
