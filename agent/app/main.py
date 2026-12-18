import ipaddress, os, secrets, socket, subprocess, sys, time
from datetime import datetime, timezone
from typing import Annotated
import psutil
from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
VERSION='0.2.0'; PAIR_TTL=300; SESSION_TTL=28800
ORIGINS=[x.strip() for x in os.getenv('ROUTERGUARD_ALLOWED_ORIGINS','http://localhost:5173,http://127.0.0.1:5173,https://router-guard.pages.dev').split(',') if x.strip()]
app=FastAPI(title='RouterGuard Local Agent',version=VERSION,docs_url=None,redoc_url=None)
app.add_middleware(CORSMiddleware,allow_origins=ORIGINS,allow_credentials=False,allow_methods=['GET','POST','OPTIONS'],allow_headers=['Authorization','Content-Type'])
pair_code=format(secrets.randbelow(100000000),'08d'); pair_expires=time.monotonic()+PAIR_TTL; sessions={}; failures={}
class PairRequest(BaseModel):
    code: str = Field(pattern=r'^\d{8}$')
def _is_loopback_request(request: Request) -> bool:
    host = request.client.host if request.client else ''
    try:
        client_is_local = ipaddress.ip_address(host).is_loopback
    except ValueError:
        return False
    return client_is_local and request.url.hostname in ('127.0.0.1', 'localhost', '::1')

def _auth(authorization: Annotated[str | None, Header()] = None) -> str:
    if not authorization or not authorization.startswith('Bearer '): raise HTTPException(401,'Pair this browser with the local agent')
    token=authorization[7:].strip()
    if sessions.get(token,0)<=time.monotonic():
        sessions.pop(token,None); raise HTTPException(401,'Session expired; pair again')
    return token
@app.middleware('http')
async def localhost_only(request: Request, call_next):
    if not _is_loopback_request(request):
        return JSONResponse(status_code=403, content={'detail':'The local agent accepts requests only through localhost.'}, headers={'Cache-Control':'no-store'})
    response=await call_next(request); response.headers['Cache-Control']='no-store'
    if request.method=='OPTIONS': response.headers['Access-Control-Allow-Private-Network']='true'
    return response
@app.on_event('startup')
async def announce_pair_code(): print('\n[RouterGuard] One-time pairing code (valid for 5 minutes): '+pair_code+'\n',flush=True)
@app.get('/health')
def health(): return {'status':'ready','agent_version':VERSION,'timestamp':datetime.now(timezone.utc).isoformat(),'router_connected':False}
@app.post('/api/v1/pair')
def pair(payload: PairRequest,request: Request):
    global pair_code
    client=request.client.host if request.client else 'unknown'; now=time.monotonic()
    attempts=[x for x in failures.get(client,[]) if now-x<PAIR_TTL]; failures[client]=attempts
    if len(attempts)>=5: raise HTTPException(429,'Too many attempts; wait five minutes')
    if now>=pair_expires or not secrets.compare_digest(payload.code,pair_code):
        attempts.append(now); failures[client]=attempts; raise HTTPException(401,'Invalid or expired pairing code')
    token=secrets.token_urlsafe(32); sessions[token]=now+SESSION_TTL; pair_code=''
    return {'access_token':token,'token_type':'bearer','expires_in':SESSION_TTL}
@app.post('/api/v1/session/revoke')
def revoke(token: Annotated[str, Depends(_auth)]): sessions.pop(token,None); return {'revoked':True}
@app.get('/api/v1/status')
def status(token: Annotated[str, Depends(_auth)]): return {'agent':'RouterGuard Local Agent','agent_version':VERSION,'state':'paired','router_connected':False,'message':'No router integration has been configured.'}
@app.get('/api/v1/network/interfaces')
def interfaces(token: Annotated[str, Depends(_auth)]):
    result=[]
    for name,addresses in psutil.net_if_addrs().items():
        ipv4=[a.address for a in addresses if a.family==socket.AF_INET and not a.address.startswith('127.')]
        if ipv4: result.append({'name':name,'ipv4':ipv4})
    return {'interfaces':result,'source':'local operating system','active_scan':False}
@app.get('/api/v1/network/neighbors')
def neighbors(token: Annotated[str, Depends(_auth)]):
    command=['arp','-a'] if sys.platform.startswith('win') else ['ip','neigh','show']
    try: output=subprocess.run(command,capture_output=True,text=True,timeout=3,check=False).stdout[:64000]
    except (OSError,subprocess.TimeoutExpired): output=''
    rows=[]
    for line in output.splitlines():
        ip=next((p.strip('()') for p in line.split() if _ipv4(p.strip('()'))),None)
        mac=next((p for p in line.split() if _mac(p)),None)
        if ip and mac: rows.append({'ip':ip,'mac':mac.lower().replace('-',':')})
    return {'neighbors':rows,'source':'operating-system neighbor cache','active_scan':False,'note':'Cache may be incomplete or stale; entries do not prove devices are currently connected.'}
def _ipv4(value):
    try: ipaddress.IPv4Address(value); return True
    except ipaddress.AddressValueError: return False
def _mac(value):
    parts=value.replace('-',':').split(':')
    return len(parts)==6 and all(len(p)==2 and all(c in '0123456789abcdefABCDEF' for c in p) for p in parts)
