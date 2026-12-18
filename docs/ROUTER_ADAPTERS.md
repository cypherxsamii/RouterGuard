# Router adapter development

Each adapter declares exact models, firmware ranges, protocols, permissions, feature limitations and end-to-end test evidence.

- available: verified end-to-end on declared model/firmware.
- requires_setup: plausible but needs a named owner-side setting/integration.
- unsupported: known incompatibility or missing hardware/API.
- unknown: not tested; never presented as supported.

## Huawei HG8546M first target

The public web-reference material describes status/device information, LAN/WLAN, security, routing, forwarding rules, configuration-file download/upload, reboot and restore-default pages. This is not proof that every ISP-customized HG8546M firmware exposes the same pages or that RouterGuard can automate them. Confirm the exact hardware and firmware and inspect the owner's own management UI before implementing any operation.

Start read-only. Verify device information and connected-client data first. Configuration backup/restore must validate exact model/firmware and preserve a user-downloadable original backup. Reboot requires an explicit confirmation and a tested local action. Factory reset must remain separately guarded because it can erase ISP/ONT provisioning.

A manually entered HG8546M identity or gateway address is not proof of router access. Do not claim a live connection until a read-only request succeeds and the returned model/firmware matches the adapter.
