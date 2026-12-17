# Local agent security model

The local agent binds only to loopback. It issues a one-time pairing code at startup, allows at most five failed attempts per client within five minutes, then issues an in-memory bearer token with an eight-hour maximum lifetime. Restarting clears sessions.

Authenticated inventory endpoints read local interface addresses and the operating-system ARP/neighbor cache. The cache may be stale or incomplete and does not prove a device is online. No active LAN scan, packet capture, router login or configuration write is implemented.

CORS origin allowlisting is defense-in-depth, not authentication. Never expose the agent port to a network or public tunnel. Browser Private Network Access compatibility and further host/origin hardening must be tested before production release.