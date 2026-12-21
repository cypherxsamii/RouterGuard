# RouterGuard WireGuard gateway architecture

## Decision

WireGuard is the selected VPN transport for RouterGuard. RouterGuard must use the official WireGuard implementations and configuration format; it must not invent a VPN protocol or claim that the Cloudflare Worker itself is a WireGuard gateway.

Official client availability includes Android, iOS, Windows, macOS and Linux. A platform client/profile is required on an endpoint device unless its router provides the WireGuard tunnel for the whole LAN.

## What each component does

- **RouterGuard web portal:** account sign-in/MFA, ownership approval, device enrollment UI, plan/authorization checks, peer lifecycle requests and status display.
- **Cloudflare Worker:** control-plane API only. It can authenticate users, enforce entitlements, validate enrollment requests and coordinate a gateway adapter. It cannot accept WireGuard UDP packets, forward customer internet traffic or become a home-LAN gateway.
- **WireGuard gateway/data plane:** must run on a compatible customer-owned router or on a separately available Linux/BSD gateway host. It terminates WireGuard tunnels and forwards traffic using OS/router routing, firewall and NAT rules.
- **Endpoint client:** official WireGuard app/profile on Android, iPhone, Windows, macOS or Linux when the router does not terminate the tunnel for that device.

## Supported deployment modes

1. **Router-hosted gateway (preferred, no extra hardware):** use only when the exact router model/firmware supports WireGuard server mode, LAN routing, firewall policy and required peer management. One router tunnel can cover devices behind it when the router routes their traffic through the tunnel. Do not infer support from a vendor name alone.
2. **Device VPN mode:** install the official WireGuard client on each supported phone/PC and enroll it as an individual peer. This protects only that device's traffic; it does not automatically give RouterGuard control over other devices on the Wi-Fi.
3. **Customer-owned gateway host:** only if the customer already has a compatible always-on host and explicitly chooses to run the gateway there. This is not a required RouterGuard PC relay and must not be silently introduced as a dependency.

## Zero-cost and hardware boundary

- Prefer router-hosted WireGuard where the customer's existing router supports it.
- Do not assume Cloudflare Workers/Pages, D1, or Cloudflare Tunnel can host a WireGuard UDP data plane.
- If neither the router nor an already-owned host can run WireGuard, full-tunnel traffic inspection/enforcement cannot be delivered under the no-extra-hardware and $0 constraints for that network. Report the limitation clearly; do not pretend that a control-plane registration equals an active gateway.
- No paid VPS, subscription, domain, API or hardware purchase may be proposed without the owner's explicit approval.

## Security requirements

- Generate each peer's private key on that endpoint (or in a trusted local OS keystore). The private key must never be uploaded to RouterGuard, D1, logs or analytics.
- The control plane receives only the peer public key, requested device label/platform, enrollment proof and non-secret status metadata.
- Authenticate and authorize each peer independently. Use unique peer keys, revocation, bounded address allocation, replay-safe enrollment, rate limits and audit records.
- A device is **protected** only after a verified WireGuard handshake and gateway-side route/firewall confirmation. A downloaded profile or successful account login is not proof of active protection.
- Full-tunnel profiles must explicitly route IPv4 and IPv6 (or clearly report any unsupported family), prevent DNS leakage where the platform allows, and define a safe disconnect/fail-open or fail-closed policy with user consent.
- Never silently change a customer's default route. Show the impact and require explicit confirmation before activating full-tunnel routing.
- Router-wide enforcement requires the router to route LAN client traffic through the WireGuard interface and apply gateway firewall policy. A device VPN does not control other LAN devices.

## Implementation sequence

1. Detect and classify whether the exact router/firmware can host a WireGuard server and route LAN traffic. Until verified, mark it unknown/unsupported.
2. Define a narrow gateway adapter contract for peer add, peer revoke, peer status and route-policy status. Do not expose arbitrary shell commands or a generic remote command endpoint.
3. Implement the control-plane enrollment API without accepting private keys or claiming a live tunnel.
4. Implement a gateway-side adapter only for a verified supported router/host, with authenticated mutually trusted control channel and strict allowlisted operations.
5. Add official client configuration downloads/QR only after gateway endpoint, public key, assigned tunnel address, DNS and routing policy are verified. Keep generated private keys local.
6. Test handshake, DNS, IPv4/IPv6 routing, policy enforcement, revocation and rollback on each declared platform/router firmware before marking it available.

## Current repository status

The current product is a hosted dashboard and Cloudflare account Worker. Existing router profiles are browser-local metadata; the Worker is not a packet gateway. The Huawei HG8546M profile is unverified and no WireGuard server capability is currently established for its owner-reported firmware. Do not enable WireGuard setup for that model until the exact firmware's server and LAN-routing support is demonstrated.

## References

- WireGuard platform installation: https://www.wireguard.com/install/
- WireGuard protocol and cryptokey routing: https://www.wireguard.com/
- Ubuntu WireGuard routing/gateway concepts: https://ubuntu.com/server/docs/how-to/wireguard-vpn/vpn-as-the-default-gateway/
- MikroTik RouterOS WireGuard support: https://manual.mikrotik.com/docs/virtual-private-networks/wireguard/
