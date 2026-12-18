# Activation-key router limits

Migration `0004_activation_key_router_limits.sql` adds a per-key router allowance. Existing keys receive a conservative default allowance of one router. New keys are created by the admin portal with an explicit limit (1–100), and the Worker validates and returns that limit from the entitlement API.

The allowance is entitlement metadata only. It is **not yet an enforced router enrollment quota**, because RouterGuard does not yet have a verified browser-only router identity/claim handshake. Do not treat a manually entered gateway IP as proof of router ownership. Enforcement must be added together with a real local adapter that proves a stable router identity, and must remain server-side.
