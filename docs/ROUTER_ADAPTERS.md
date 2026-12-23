# Multi-vendor router adapter development

RouterGuard targets routers, gateways, ONTs and network appliances across manufacturers—not one router model.

## Manufacturer identification coverage

The identity registry recognizes these manufacturer/platform families as starting points:

- Consumer Wi-Fi/router brands: TP-Link, ASUS, NETGEAR, D-Link, Tenda, Mercusys, Linksys, Xiaomi, Zyxel, Cudy, TOTOLINK, Keenetic, AVM FRITZ!Box, Synology Router, GL.iNet.
- ISP gateways and ONTs: Huawei, ZTE, Nokia, FiberHome, Sercomm, Arcadyan, ARRIS, Technicolor, Sagemcom, Calix, Adtran.
- Prosumer, enterprise and network platforms: MikroTik RouterOS, OpenWrt, OPNsense, Ubiquiti UniFi/EdgeRouter, Cisco, Aruba, Juniper, DrayTek, Ruijie/Reyee.
- Additional mesh and consumer platforms: Google Nest Wifi, Amazon eero, Belkin, Buffalo and Firewalla.
- Additional security and enterprise gateways: Fortinet FortiGate, Sophos Firewall, SonicWall, Palo Alto Networks, Netgate/pfSense, WatchGuard, Ruckus, Cambium Networks, Extreme Networks, EnGenius and Peplink.
- Additional ISP/OEM gateway families: Comtrend, MitraStar and Vantiva.

Additional model-only candidates include Huawei EchoLife, ZTE ZXHN, FiberHome AN-series, D-Link DIR/COVR, Tenda Nova, Mercusys Halo, Zyxel Armor, GL.iNet Slate/Beryl/Opal and MikroTik hAP/CCR/RouterBOARD. Prefix-based matches are deliberately narrow and remain unverified until the live device identity is authenticated.

The registry can also recognize a small set of distinctive product-family names when the manufacturer field is blank (for example TP-Link Deco/Archer/Omada, NETGEAR Orbi/Nighthawk, Linksys Velop, ASUS ZenWiFi, Nokia Beacon and Xiaomi Mi/Redmi Router). These are candidate family matches only; ambiguous chipset names, generic model codes and broad terms are intentionally not treated as proof.

This is a manufacturer-family recognition list, not a claim that every model or firmware is already supported. New brands and OEM/rebranded devices must be added as evidence is collected. Unknown devices must remain visible as Generic/Unknown rather than being silently misidentified.

## Capability states

Each adapter declares exact models, firmware ranges, protocols, permissions, feature limitations and end-to-end test evidence.

- available: verified end-to-end on declared model/firmware.
- requires_setup: plausible but needs a named owner-side setting/integration.
- unsupported: known incompatibility or missing hardware/API.
- unknown: not tested; never presented as supported.

A manufacturer match alone never unlocks monitoring or controls. Device identity, firmware, owner authorization and a working authenticated management channel are separate checks. A model string manually entered by a user is not proof of a live router connection.

## Discovery boundaries

A normal web page cannot silently enumerate every device on a private LAN or bypass browser Private Network Access, CORS, TLS, router authentication, ISP locks or network segmentation. RouterGuard must not use password guessing, hidden endpoints, port scanning, or credential bypass.

The browser assistant may check an owner-selected private gateway using limited unauthenticated GET requests, with credentials omitted. A readable response means only that a page responded; it does not prove router identity or ownership. If browser policy blocks the request, report the limitation rather than claiming the router is offline.

For broader automatic identification, prefer safe evidence exposed by the owner's selected router connection: authenticated device information, standard management protocols such as SNMP/CWMP/USP when enabled by the owner, or an authorized controller API. Do not require a PC agent, localhost relay, paid service or an extra middle computer.

## Adapter implementation order

1. Identify manufacturer/platform family without granting privileges.
2. Confirm exact model, hardware revision and firmware from a router-authenticated response.
3. Verify the owner-authorized management channel and its permission scope.
4. Start read-only: status, uptime, WAN/LAN interfaces and connected clients only where the device exposes them.
5. Add traffic counters, DNS insights and network-wide controls only after per-firmware tests.
6. Keep packet capture, firewall writes, device restrictions, reboot, backup/restore and factory reset disabled unless the exact platform exposes a safe, tested API and the owner explicitly confirms each action.

## Huawei HG8546M example (not the sole target)

The public web-reference material describes status/device information, LAN/WLAN, security, routing, forwarding rules, configuration-file download/upload, reboot and restore-default pages. This is not proof that every ISP-customized HG8546M firmware exposes the same pages or that RouterGuard can automate them. Confirm the exact hardware and firmware and inspect the owner's own management UI before implementing any operation.

The reported HG8546M hardware revision 180F.A and firmware V5R020C00S255 remain unverified. TR-069 is a candidate device-initiated management channel only when the owner can configure the ACS settings. Never replace an existing provider-managed ACS without authorization.

Start read-only. Verify device information and connected-client data first. Configuration backup/restore must validate exact model/firmware and preserve a user-downloadable original backup. Reboot requires an explicit confirmation and a tested local action. Factory reset must remain separately guarded because it can erase ISP/ONT provisioning.

## Huawei HG8546M validation checklist

The exact-firmware evidence matrix, read-only capability acceptance criteria, fixture rules and fail-closed promotion requirements are documented in [Huawei HG8546M read-only capability validation](HUAWEI_HG8546M_VALIDATION.md). Do not mark a feature available until its exact model/hardware/firmware tuple passes those checks.

## Authenticated identity evidence contract

The shared identity evidence gate is implemented in `src/routerIdentityEvidence.ts`. It fails closed unless all of the following are supplied by a trusted, firmware-specific integration: an authenticated router management channel, a verified router-side identity challenge, verified manufacturer + exact model + hardware revision + firmware, and a fresh observation with a future expiry. Evidence older than five minutes is stale. Manual profile values, registry text matches, a readable gateway HTTP page, and RouterGuard account/profile attestation are explicitly non-authoritative sources and can never verify router identity.

This module is a validation contract, not an identity detector or attestation issuer. No current adapter is promoted by adding this helper; a future adapter must obtain the evidence from its own authenticated router-side protocol and test expiry/revocation behavior before any capability can be enabled.
