# RouterGuard Local Agent (Windows 10)

Starter only: this service does not log into routers, scan ports, capture packets or change settings. Future modules require explicit consent and verified support.

Run on a device/network you own or administer. Keep bound to localhost until authenticated pairing and TLS are implemented.

```powershell
py -m venv .venv
.venv\\Scripts\\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8765
```
Open http://127.0.0.1:8765/health
