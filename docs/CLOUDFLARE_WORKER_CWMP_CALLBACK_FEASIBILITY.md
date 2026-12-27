# Cloudflare Worker feasibility assessment for CWMP Connection Requests

## Decision

**Not approved for implementation on the current Worker architecture.** Keep ACS-to-CPE Connection Request disabled. This is a conservative engineering decision based on the documented Cloudflare Workers Fetch behavior reviewed on 2026-12-27; it is not a claim that Cloudflare can never support a safe design.

## What the platform documentation confirms

Cloudflare's deployed Workers global `fetch()` applies platform protections that reject direct IP-literal destinations and hostnames resolving to private, loopback, link-local, broadcast, or internal Cloudflare IP ranges. The Workers Fetch API also supports redirect handling modes; use of `redirect: "error"` rejects redirects, while `redirect: "manual"` exposes redirect responses for inspection.

These controls are useful defense-in-depth. They reduce common SSRF paths, but they do not, by themselves, demonstrate that an application can resolve an arbitrary CPE hostname, validate every A/AAAA answer, and pin the exact validated public address to the subsequent outbound connection.

The documented `resolveOverride` option is not a general DNS pinning mechanism: it overrides resolution with an alternate hostname and only takes effect when both the request hostname and override hostname are within the same Cloudflare zone. It cannot be treated as a way to pin arbitrary customer CPE hostnames to a validated IP address.

## Remaining blockers

1. No documented Worker Fetch control has been established that binds a separately validated arbitrary-host DNS answer to the actual socket destination for the same request.
2. The platform's private-address blocking does not prove the complete mixed-answer and DNS-rebinding acceptance tests required by RouterGuard's security design.
3. The router's Connection Request URL has not been supplied as safe, redacted evidence, and its public reachability has not been established. A private LAN or CGNAT-only URL is not reachable from a cloud ACS without an owner-controlled inbound path.
4. The exact HS8145C5 firmware's Connection Request HTTP method and authentication scheme have not been verified in an authorized lab.
5. No callback request has been sent and no router settings have been changed.

## Safe implementation boundary

- Keep the server-side HS8145C5 enrollment rejection in place; it must run before credential generation.
- Do not add an outbound fetch, URL input, callback endpoint, generic proxy, or Connection Request credential issuance.
- Do not use the browser, user's PC, localhost, or a local agent as a relay.
- Do not copy ACS Inform credentials into Connection Request fields.
- Continue device-initiated HTTPS Inform and bounded read-only polling only.
- Revisit implementation only if a reviewed architecture can prove destination pinning / rebinding resistance, exact protocol authentication, public reachability, ownership binding, rate limits, redirect rejection, and secret-safe audit behavior.

## Evidence reviewed

- Cloudflare Workers Fetch: https://developers.cloudflare.com/workers/runtime-apis/fetch/
  - Documents automatic blocking of direct IP literals and hostnames resolving to private, loopback, link-local, broadcast, and internal Cloudflare IP ranges.
  - Documents `redirect: "error"` and `redirect: "manual"` behavior.
- Cloudflare Workers Request: https://developers.cloudflare.com/workers/runtime-apis/request/
  - Documents `resolveOverride` as an alternate-hostname override restricted to hostnames within the same zone, not arbitrary-host DNS pinning.

This assessment should be rechecked against current Cloudflare documentation before any future callback design is approved.
