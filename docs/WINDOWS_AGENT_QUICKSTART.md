# Windows 10 local agent quick start

Use this only on a PC and network you own or are authorized to administer.

## 1. Get the project

Download the repository ZIP from GitHub or clone it, then open PowerShell in the extracted `RouterGuard` folder.

## 2. Start the local agent

```powershell
cd agent
py -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8765
```

Leave this PowerShell window open. The agent prints a one-time 8-digit pairing code that expires in five minutes.

## 3. Pair the dashboard

Open the RouterGuard dashboard over its HTTPS Cloudflare Pages URL (or use the local Vite development URL), open **Local agent**, and enter the code printed in PowerShell.

If Windows or the browser asks for local-network permission, allow it only for the RouterGuard page you intended to use. The agent should remain bound to `127.0.0.1`.

## What this currently provides

- A short-lived, in-memory browser session.
- Local network-interface details and the operating-system ARP/neighbor cache.
- Manual refresh and disconnect/revoke controls in the dashboard.

It does not yet log into the Huawei router, prove all cached devices are online, capture packets, inspect HTTPS content, change router settings, or provide live traffic totals. The OS neighbor cache may be empty, stale, or incomplete.

## Safety

- Do not change the agent bind address to `0.0.0.0`.
- Do not forward port 8765 or expose it through a public tunnel.
- Restarting the agent clears active sessions.
- Never paste router admin passwords into the pairing field.