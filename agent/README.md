# RouterGuard Local Agent (Windows 10)

## This milestone
- Binds to loopback only (`127.0.0.1`); it does not listen on the LAN.
- Prints a one-time 8-digit pairing code. It expires in five minutes and can be used once.
- Issues an in-memory bearer token for up to eight hours. Restarting clears sessions.
- Authenticated endpoints read local interface addresses and the OS ARP/neighbor cache only.
- No active LAN scan, packet capture, router login or configuration change is implemented.
- Browser origins are allowlisted through `ROUTERGUARD_ALLOWED_ORIGINS`.

## Install and run
Python 3.10+ required.

```powershell
cd agent
py -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8765
```

Keep the terminal open. Copy the one-time code printed by the agent; do not share it. Health check: http://127.0.0.1:8765/health

## Security
- Never bind to `0.0.0.0`, forward port 8765, or expose it through a tunnel.
- Pairing code and bearer sessions are memory-only. Restart to revoke all sessions.
- CORS is defense-in-depth, not authentication.
- Browser Private Network Access compatibility and stronger host/origin hardening still need production testing.
- No router admin password is accepted.