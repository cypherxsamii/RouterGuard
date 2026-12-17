# Router adapter development

Each adapter declares exact models, firmware ranges, protocols, permissions and feature limitations.
- available: verified end-to-end on declared model/firmware.
- requires_setup: plausible but needs a named user-side setting/integration.
- unsupported: known incompatibility or missing hardware/API.
- unknown: not tested; never presented as supported.

The Huawei GPON/ONT profile is conservative. A manually entered HG8546M identity is not proof of API access. Verify exact firmware and read-only interface before live data.
