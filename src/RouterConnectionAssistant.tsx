import {useEffect,useState} from 'react';
import {AlertTriangle,CheckCircle2,ExternalLink,LockKeyhole,RefreshCw,Router,Save} from 'lucide-react';
import type {RouterIdentity} from './types';
import {getApiBase} from './apiBase';
import {assessCapabilities,identifyAdapter} from './adapters/registry';
import {isPrivateGateway} from './routerGateway';
import {buildRouterManagementUrl,isValidRouterPort} from './routerManagementUrl';
import RouterCwmpEnrollment from './RouterCwmpEnrollment';

const API_BASE=getApiBase();
const identityEvidence=(router:RouterIdentity,hardwareRevision:string,firmware:string)=>({adapter:identifyAdapter(router),manufacturer:router.manufacturer.trim(),model:router.model.trim(),hardwareRevision:hardwareRevision.trim(),firmware:(firmware||router.firmware||'').trim()});

type ConnectionState='idle'|'checking'|'reachable'|'blocked';
type ManualDetails={isp:string;hardwareRevision:string;firmware:string;managementUrl:string;protocol:'auto'|'http'|'https'|'api'|'snmp';port:string;username:string;notes:string};
const emptyDetails:ManualDetails={isp:'',hardwareRevision:'',firmware:'',managementUrl:'',protocol:'auto',port:'',username:'',notes:''};
const keyFor=(id:string)=>'routerguard-connection-details:'+id;
function integrationForRouter(router:RouterIdentity){const id=identifyAdapter(router).id;return id==='generic'?'':id;}

export default function RouterConnectionAssistant({profileId,gateway,router,networkOperator,networkAsn,publicIp,mfaEnabled}:{profileId:string;gateway:string;router:RouterIdentity;networkOperator?:string|null;networkAsn?:number|null;publicIp?:string|null;mfaEnabled:boolean}){
 const [details,setDetails]=useState<ManualDetails>(emptyDetails);
 const [state,setState]=useState<ConnectionState>('idle');
 const [message,setMessage]=useState('Select or save a router profile to begin the automatic authorized connection check.');
 const [lastChecked,setLastChecked]=useState('');
 const [preflightState,setPreflightState]=useState<'idle'|'checking'|'allowed'|'denied'>('idle');
 const [preflightMessage,setPreflightMessage]=useState('Backend authorization has not been checked. This check never sends router credentials or executes a router command.');
 const profileIdentity:RouterIdentity={...router,hardwareRevision:details.hardwareRevision.trim(),firmware:(details.firmware||router.firmware||'').trim()};
 const evidence=identityEvidence(profileIdentity,details.hardwareRevision,details.firmware);
 const capabilities=assessCapabilities(profileIdentity);
 useEffect(()=>{if(!profileId){setDetails(emptyDetails);setState('idle');setMessage('Save a router profile to begin.');return;}try{const raw=localStorage.getItem(keyFor(profileId));setDetails(raw?{...emptyDetails,...JSON.parse(raw)}:emptyDetails);}catch{setDetails(emptyDetails);} },[profileId]);
 async function checkConnection(protocolPreference:ManualDetails['protocol']=details.protocol,portPreference=details.port){
  if(!profileId){setState('blocked');setLastChecked(new Date().toLocaleString());setMessage('Add and select a router profile first. Then retry will check that saved private gateway.');return;}
  if(!isPrivateGateway(gateway)){setState('blocked');setLastChecked(new Date().toLocaleString());setMessage('A valid private IPv4 or ULA IPv6 gateway is required. Enter the gateway supplied by your network administrator or router settings.');return;}
  if(!isValidRouterPort(portPreference)){setState('blocked');setMessage('Management port must be a canonical number from 1 to 65535, or left blank for the default port.');return;}
  if(protocolPreference==='api'||protocolPreference==='snmp'){setState('blocked');setMessage(protocolPreference.toUpperCase()+' probing is not implemented in this browser. No HTTP/HTTPS fallback or router request was made.');return;}
  setState('checking');setMessage('Trying the saved router gateway over HTTPS and HTTP, checking the standard router management page. No credentials are sent.');setLastChecked(new Date().toLocaleString());
  const protocols:('https'|'http')[]=protocolPreference==='http'?['http']:protocolPreference==='https'?['https']:['https','http'];
  let lastError='No response received.';
  const paths=['/'];
  for(const protocol of protocols){
   for(const path of paths){
    const controller=new AbortController();const timer=window.setTimeout(()=>controller.abort(),4500);
    try{
     const target=buildRouterManagementUrl(gateway,protocol,portPreference,path);if(!target)continue;const response=await fetch(target,{method:'GET',mode:'cors',credentials:'omit',cache:'no-store',redirect:'manual',signal:controller.signal});
     window.clearTimeout(timer);
     if(response.type==='opaqueredirect'||response.status===0){lastError='The '+protocol.toUpperCase()+' '+path+' endpoint redirected or returned an unreadable response.';continue;}
     setState('reachable');
     setMessage('A readable router management response was received from '+protocol.toUpperCase()+' '+path+' (HTTP '+response.status+'). This confirms only that the page responded—not router identity, a logged-in session, or permission to control traffic.');
     return;
    }catch(error){
     window.clearTimeout(timer);
     lastError=error instanceof Error&&error.name==='AbortError'?'Timed out waiting for '+protocol.toUpperCase()+' '+path+'.':'Browser blocked or could not read '+protocol.toUpperCase()+' '+path+' (CORS / Private Network Access / TLS / network restriction).';
    }
   }
  }
  setState('blocked');
  setMessage('Router connection failed: '+lastError+' The browser cannot distinguish a router that is offline from one that blocks cross-origin access. Use the manual details below and open the router login page to confirm access.');
 }
 useEffect(()=>{if(!profileId)return;if(!isPrivateGateway(gateway)){setState('blocked');setMessage('Router connection failed: the saved gateway is missing or is not a supported private IPv4 or ULA IPv6 address. Add the correct gateway in Router profile settings.');return;}let preference:ManualDetails['protocol']='auto';let savedPort='';try{const saved=JSON.parse(localStorage.getItem(keyFor(profileId))||'{}');if(['auto','http','https','api','snmp'].includes(saved.protocol))preference=saved.protocol;if(typeof saved.port==='string')savedPort=saved.port;}catch{}void checkConnection(preference,savedPort);},[profileId,gateway]);
 async function checkBackendAuthorization(){
  const integrationId=integrationForRouter(router);
  if(!API_BASE){setPreflightState('denied');setPreflightMessage('RouterGuard API is not configured in this browser. No request was made.');return;}
  if(!profileId||!isPrivateGateway(gateway)){setPreflightState('denied');setPreflightMessage('Save a router profile with a valid private IPv4 or ULA IPv6 gateway before requesting authorization.');return;}
  if(!integrationId){setPreflightState('denied');setPreflightMessage('This exact manufacturer/model does not yet have a registered backend integration. No router request was made.');return;}
  setPreflightState('checking');setPreflightMessage('Checking signed-in account, server-side plan entitlement and verified router capability. No router command is being executed.');
  try{
   const attestationResponse=await fetch(API_BASE+'/api/router/profiles/attest',{method:'POST',credentials:'include',headers:{'content-type':'application/json'},body:JSON.stringify({routerProfileId:profileId,gateway,integrationId,manufacturer:router.manufacturer,model:router.model})});
   const attestation=await attestationResponse.json().catch(()=>({}));
   if(!attestationResponse.ok||typeof attestation?.profileAttestation!=='string')throw new Error(attestation?.error||'The signed account-to-profile binding was not granted.');
   const response=await fetch(API_BASE+'/api/router/commands/authorize',{method:'POST',credentials:'include',headers:{'content-type':'application/json'},body:JSON.stringify({routerProfileId:profileId,gateway,integrationId,action:'read_status',ownerConfirmed:false,profileAttestation:attestation.profileAttestation})});
   const data=await response.json().catch(()=>({}));
   if(response.ok&&data?.allowed===true){setPreflightState('allowed');setPreflightMessage('Account-bound profile attestation and backend policy preflight passed. This is not a live router connection: router-side authorization and a verified browser adapter are still required. No router request was made.');return;}
   setPreflightState('denied');
   const detail=[data?.reason,data?.nextStep,data?.error].find(value=>typeof value==='string'&&value.trim());
   setPreflightMessage((detail||'Backend authorization was not granted. No router request was made.')+' '+(data?.adapterStatus?'Adapter: '+data.adapterStatus+'. ':'')+(data?.firmwareStatus?'Firmware: '+data.firmwareStatus+'. ':'')+(data?.featureStatus?'Feature: '+data.featureStatus+'.':''));
  }catch{setPreflightState('denied');setPreflightMessage('Could not reach the RouterGuard authorization service. No router request was made. Check your sign-in session and try again.');}
 }
 function save(){if(!profileId){setMessage('Select a saved router profile before saving details.');return;}try{const storageKey=keyFor(profileId);const serialized=JSON.stringify(details);localStorage.setItem(storageKey,serialized);const saved=localStorage.getItem(storageKey);if(saved!==serialized)throw new Error('The browser did not confirm the saved value.');setMessage('Saved successfully in this browser for the selected router profile. These details are not synced to your account or other devices.');}catch(error){setMessage(error instanceof Error&&error.name==='QuotaExceededError'?'Could not save: this browser storage is full. Free some site storage and try again.':'Could not save router details: browser storage is blocked or unavailable. Allow site storage for RouterGuard and retry.');}}
 const inputStyle={width:'100%',boxSizing:'border-box' as const,padding:'10px 12px',borderRadius:9,border:'1px solid var(--border,#334155)',background:'var(--surface-2,rgba(127,127,127,.08))',color:'inherit',font:'inherit'};
 const labelStyle={display:'grid',gap:6,fontSize:11,fontWeight:700,letterSpacing:'.04em',color:'var(--muted,#94a3b8)'};
 const pageUrl=buildRouterManagementUrl(gateway,details.protocol,details.port,details.managementUrl);
 return <section className="panel" aria-live="polite">
  <div className="paneltitle"><div><h2><Router size={17}/> Router discovery & authorized connection</h2><p>Automatic check first; manual identification and setup remain available.</p></div><button type="button" className="outline" onClick={()=>void checkConnection()} disabled={state==='checking'}><RefreshCw size={14}/> {state==='checking'?'Checking…':'Retry connection'}</button></div>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(170px,1fr))',gap:10,padding:12,border:'1px solid var(--border,#334155)',borderRadius:10,marginBottom:14}} aria-label="Router identity evidence">
   <div><small>MANUFACTURER FAMILY</small><p style={{margin:'4px 0',fontWeight:700}}>{evidence.adapter.id==='generic'?'Unknown / generic':evidence.adapter.label}</p><small>{evidence.adapter.id==='generic'?'No registry family match':'Registry text match only · not hardware verified'}</small></div>
   <div><small>EXACT MODEL</small><p style={{margin:'4px 0',fontWeight:700}}>{evidence.model||'Not supplied'}</p><small>Profile value · not independently verified</small></div>
   <div style={{display:'grid',alignContent:'start',gap:8}}><label style={{display:'grid',gap:6,fontSize:11,fontWeight:700,letterSpacing:'.04em',color:'var(--muted,#94a3b8)'}}>HARDWARE REVISION<input style={inputStyle} value={details.hardwareRevision} onChange={e=>setDetails({...details,hardwareRevision:e.target.value})} placeholder="e.g. 180F.A" aria-label="Hardware revision"/><small>Owner-supplied value · not independently verified</small></label><button type="button" className="outline" onClick={save} disabled={!profileId}><Save size={14}/> Save router details</button></div>
   <div><small>FIRMWARE</small><p style={{margin:'4px 0',fontWeight:700}}>{evidence.firmware||'Not supplied'}</p><small>Profile value · not independently verified</small></div>
  </div>
  <div style={{display:'grid',gap:10,padding:12,border:'1px solid var(--border,#334155)',borderRadius:10,marginBottom:14}}>
   <div><b>Router capability assessment</b><p style={{margin:'4px 0 0',fontSize:12,color:'var(--muted,#94a3b8)'}}>Model matching is informational only. A capability is not live or usable until the exact hardware, firmware, protocol and authorization are verified.</p></div>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(210px,1fr))',gap:8}}>
    {capabilities.map(capability=><div key={capability.id} style={{padding:10,border:'1px solid var(--border,#334155)',borderRadius:8,background:'var(--surface-2,rgba(127,127,127,.05))'}}>
     <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,flexWrap:'wrap'}}><b style={{fontSize:13}}>{capability.label}</b><span style={{fontSize:10,fontWeight:700,textTransform:'uppercase',letterSpacing:'.04em',color:capability.state==='available'?'#16a34a':capability.state==='unsupported'?'#dc2626':'var(--muted,#94a3b8)'}}>{capability.state==='available'?'Available':capability.state==='requires_setup'?'Setup required':capability.state==='unsupported'?'Unsupported':'Not verified'}</span></div>
     <small style={{display:'block',marginTop:4,color:'var(--muted,#94a3b8)'}}>{capability.level==='basic'?'Basic':capability.level==='advanced'?'Advanced':'Gateway'} · {capability.reason}</small>
    </div>)}
   </div>
  </div>
  <div style={{display:'flex',alignItems:'flex-start',gap:10,padding:12,borderRadius:10,marginBottom:14,background:state==='blocked'?'rgba(220,38,38,.10)':state==='reachable'?'rgba(22,163,74,.10)':'rgba(127,127,127,.08)',border:'1px solid '+(state==='blocked'?'rgba(220,38,38,.45)':state==='reachable'?'rgba(22,163,74,.4)':'var(--border,#334155)')}}>
   {state==='blocked'?<AlertTriangle color="#dc2626"/>:state==='reachable'?<CheckCircle2 color="#16a34a"/>:<LockKeyhole/>}
   <div><b style={{color:state==='blocked'?'#dc2626':state==='reachable'?'#16a34a':'inherit'}}>{state==='checking'?'Checking router connection…':state==='reachable'?'Management page responded — access not authenticated':state==='blocked'?'Router response not verified':'Connection check pending'}</b><p style={{margin:'5px 0 0',fontSize:13}}>{message}</p>{lastChecked&&<small>Last attempt: {lastChecked}</small>}</div>
  </div>
  <div style={{display:'grid',gap:8,padding:12,border:'1px solid var(--border,#334155)',borderRadius:10,marginBottom:14}}><div style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap'}}><b>Backend authorization preflight</b><button type="button" className="outline" onClick={()=>void checkBackendAuthorization()} disabled={preflightState==='checking'||!profileId}>{preflightState==='checking'?'Checking…':'Check authorization'}</button></div><p style={{margin:0,fontSize:13}} aria-live="polite">{preflightMessage}</p><small>State: {preflightState==='allowed'?'Policy passed — router not connected':preflightState==='denied'?'Not authorized / unavailable':preflightState==='checking'?'Checking':'Not checked'}</small></div>
  <RouterCwmpEnrollment key={profileId} profileId={profileId} manufacturer={router.manufacturer} model={router.model} mfaEnabled={mfaEnabled}/>
  <div className="safe" role="status" style={{marginBottom:14}}><LockKeyhole size={15}/> <b>Router ownership: not verified.</b> A saved gateway, matching model name, reachable login page, or RouterGuard account does not prove that this browser controls this physical router. Automatic ownership verification and live monitoring stay locked until a firmware-specific adapter completes a router-side authenticated challenge and can detect when that authorization expires. This browser cannot reliably read the Wi-Fi SSID/BSSID or default gateway on its own.</div>\n  <div className="safe" style={{marginBottom:14}}><AlertTriangle size={15}/> <b>Firmware upgrade safety:</b> RouterGuard will not upload or flash firmware automatically. Do not install generic, third-party, or another HG8546M revision's firmware. An ONT firmware image must be approved for the exact hardware revision, ISP/OLT provisioning and current software; an incompatible image can disable fibre registration, internet, voice or permanently brick the ONT. Use only an Orbit/Huawei-provided package and recovery procedure.</div>\n  <p style={{fontSize:13}}>ISP / network operator is detected automatically from the public IP connection metadata; you do not need to enter it when detection succeeds. This can identify an upstream carrier instead of a retail ISP. RouterGuard separately tries the saved local gateway without sending a username or password. A browser CORS or Private Network Access block is not proof that the router is offline. No port scan, password guessing or security bypass is performed.</p>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(210px,1fr))',gap:12,marginTop:16}}>
   <label style={labelStyle}>ISP / NETWORK PROVIDER<input style={inputStyle} value={networkOperator||details.isp} onChange={e=>setDetails({...details,isp:e.target.value})} placeholder="Automatically detected from public IP" readOnly={Boolean(networkOperator)}/><small>{networkOperator?(networkAsn?`Automatically detected · AS${networkAsn}`:'Automatically detected from network metadata'):publicIp?'Public IP found; ISP/operator name unavailable. Manual entry is optional.':'Detecting public network operator… If unavailable, manual entry is optional.'}</small></label>
   
   <label style={labelStyle}>MANUFACTURER<input style={inputStyle} value={router.manufacturer} readOnly/></label>
   <label style={labelStyle}>MODEL<input style={inputStyle} value={router.model} readOnly/></label>
   <label style={labelStyle}>FIRMWARE<input style={inputStyle} value={details.firmware||router.firmware||''} onChange={e=>setDetails({...details,firmware:e.target.value})} placeholder="Firmware version"/></label>
   <label style={labelStyle}>MANAGEMENT PROTOCOL<select style={inputStyle} value={details.protocol} onChange={e=>setDetails({...details,protocol:e.target.value as ManualDetails['protocol']})}><option value="auto">Auto (HTTPS then HTTP)</option><option value="https">HTTPS</option><option value="http">HTTP</option><option value="api">Vendor API (not implemented)</option><option value="snmp">SNMP (not implemented)</option></select></label>
   <label style={labelStyle}>LOCAL GATEWAY<input style={inputStyle} value={gateway} readOnly/></label>
   <label style={labelStyle}>MANAGEMENT PORT<input style={inputStyle} inputMode="numeric" value={details.port} onChange={e=>setDetails({...details,port:e.target.value.replace(/[^0-9]/g,'').slice(0,5)})} placeholder="Default port"/></label>
   <label style={labelStyle}>MANAGEMENT PAGE URL<input style={inputStyle} value={details.managementUrl} onChange={e=>setDetails({...details,managementUrl:e.target.value})} placeholder="Optional router login URL"/></label>
   <label style={labelStyle}>ADMIN USERNAME (OPTIONAL)<input style={inputStyle} value={details.username} onChange={e=>setDetails({...details,username:e.target.value})} placeholder="Stored only in this browser" autoComplete="off"/></label>
  </div>
  <label style={{...labelStyle,marginTop:12}}>NETWORK / ACCESS NOTES<textarea style={{...inputStyle,minHeight:72,resize:'vertical'}} value={details.notes} onChange={e=>setDetails({...details,notes:e.target.value})} placeholder="ISP restrictions, VLAN, bridge mode, authorized access method…"/></label>
  <div style={{display:'flex',gap:10,flexWrap:'wrap',marginTop:14}}><button type="button" className="outline" onClick={save} disabled={!profileId}><Save size={14}/> Save manual details</button><button type="button" className="outline" onClick={()=>{if(pageUrl)window.open(pageUrl,'_blank','noopener,noreferrer');}} disabled={!pageUrl}><ExternalLink size={14}/> Open router login page</button></div>
  <div className="safe" style={{marginTop:14}}><LockKeyhole size={15}/> Manual details stay in this browser. Do not enter router passwords into RouterGuard. Log in on the router's own page. Traffic controls remain disabled until an exact firmware adapter and owner-authorized control API are verified.</div>
 </section>;
}
