# CWMP Connection Request security design (implementation gate)

## Status

**Design only — not implemented.** RouterGuard currently accepts device-initiated HTTPS CWMP Inform and performs bounded read-only polling. It does not send ACS-initiated Connection Requests to a CPE. Do not expose a UI toggle, issue Connection Request credentials, or claim reverse reachability until every gate below is implemented and tested.

## Why this is a separate channel

A CWMP Connection Request is an ACS-initiated HTTP(S) request to the CPE-provided Connection Request URL. It is not the same as the router's outbound Inform request. The CPE may be behind NAT, have a changing address, use a private address, or be unreachable from the public internet. A valid Inform therefore does not prove that the ACS can reach the CPE in the reverse direction.

The owner-provided HS8145C5 screen marks both Connection Request fields as required. RouterGuard must not copy its ACS username/password into those fields. The exact firmware's behavior and ISP policy must be confirmed before any router-side change.

## Mandatory security gates before implementation

1. **Authenticated ownership binding**
   - Accept a Connection Request URL and credentials only from an authenticated, active enrollment bound to the exact CPE identity already verified by Inform.
   - Do not accept arbitrary URLs from browser input, query parameters, Inform parameters, or unauthenticated requests.
   - Store only a one-way password verifier where protocol compatibility permits; encrypt any secret that must later be replayed, with a separately managed encryption key. Never log secrets or return them after initial display.

2. **Strict URL policy / SSRF defense**
   - HTTPS only; reject userinfo, fragments, unexpected ports, malformed hosts, IP literals unless a narrowly reviewed public-address policy explicitly allows them, and all private, loopback, link-local, multicast, reserved, and metadata-service destinations.
   - Resolve and validate every A/AAAA answer. Reject mixed public/private answer sets. Defend against DNS rebinding by ensuring the validated destination is the destination actually contacted; if the runtime cannot guarantee this, do not implement arbitrary-host callbacks.
   - Disable redirects (redirect: manual) and reject every 3xx response. Never follow a redirect to a second host.
   - Use a strict timeout, response-size cap, and per-enrollment/account rate limit. Do not permit caller-controlled methods, headers, or request bodies.

3. **Protocol and authentication**
   - Implement only the CWMP Connection Request method and authentication scheme actually supported by the exact firmware and applicable CWMP version. Do not guess Basic/Digest behavior.
   - Require HTTPS certificate validation. Never disable TLS verification.
   - Keep Connection Request credentials distinct from ACS Inform credentials. Never reuse the ACS secret.
   - Do not expose the callback as a general-purpose fetch/proxy endpoint.

4. **Abuse and privacy controls**
   - Require CSRF-safe, account-authenticated user action plus explicit owner authorization before sending a callback.
   - Rate-limit by account, enrollment, and destination; add cooldown and audit event without recording secrets or full credential-bearing URLs.
   - Reject revoked, expired, identity-mismatched, or stale enrollments.
   - Return generic errors to clients; keep detailed diagnostics secret-free.

5. **Operational feasibility**
   - Prove the Cloudflare Worker runtime can safely enforce DNS/IP destination policy at connection time. If it cannot, do not ship arbitrary CPE callbacks through Worker fetch.
   - Verify the router's Connection Request URL is externally reachable over the public internet. Private LAN URLs and CGNAT-only addresses are not reachable by a cloud ACS without a customer-controlled inbound path. Do not introduce a PC relay or localhost agent as a workaround.
   - Confirm the $0 Cloudflare plan's current runtime/network constraints before relying on any additional infrastructure.

## Required tests before enabling the feature

- Reject HTTP, malformed URLs, userinfo, fragments, unexpected ports, IP literals outside an explicitly approved policy, and private/loopback/link-local/reserved/metadata destinations.
- Reject mixed DNS answer sets and prove DNS rebinding cannot change the contacted destination; otherwise feature remains disabled.
- Reject redirects, including redirects to private IPs and alternate hostnames.
- Enforce timeout, response-size cap, cooldown, and account/enrollment rate limits.
- Prove expired/revoked/mismatched enrollments cannot trigger a callback.
- Prove ACS credentials cannot be used as Connection Request credentials.
- Verify the exact Huawei firmware's required authentication scheme and externally reachable URL in an authorized lab before a real-router test.
- Confirm no credentials appear in logs, traces, errors, analytics, or API responses after initial issuance.

## Current product behavior

Until all gates pass:
- Keep HS8145C5 enrollment paused when its observed form requires Connection Request credentials.
- Do not generate or suggest Connection Request credentials.
- Do not send outbound requests to any router-supplied URL.
- Continue supporting only the existing authenticated device-initiated Inform and bounded read-only polling path.
- Do not change router settings or claim live reverse connectivity.

## Acceptance criteria

The feature may be considered implemented only when the security controls and tests above pass, the exact-device protocol behavior is verified, public reachability is demonstrated without a PC relay, and the UI clearly distinguishes Inform connectivity from successful Connection Request delivery.