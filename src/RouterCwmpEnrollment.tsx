import {useCallback,useEffect,useState} from 'react';
import {Copy,RefreshCw,ShieldCheck,Unplug} from 'lucide-react';
import {getApiBase} from './apiBase';
import {normalizeTrafficHistorySample,readLocalTrafficHistory} from './routerCwmpTrafficHistory.mjs';
import HuaweiConfigPreflight from './HuaweiConfigPreflight';
type Evidence={channelStatus:'authenticated_fresh'|'not_ready';identityEvidence:'router_reported_identity_authenticated'|'incomplete';observedAt:string|null;deviceInfoComplete:boolean;reasons:string[];routerOwnership:'not_verified';routerControlAuthorized:false};
type Enrollment={id:string;routerProfileId:string;manufacturer:string;productClass:string;expectedSerialNumber:string|null;observedManufacturer:string|null;observedProductClass:string|null;serialNumber:string|null;status:'pending'|'connected'|'revoked';lastInformAt:string|null;informCount:number;expiresAt:string;deviceInfoJson:string|null;deviceInfoUpdatedAt:string|null;connectedHostsJson:string|null;connectedHostsUpdatedAt:string|null;connectedHostsStatus:'not_requested'|'pending'|'available'|'empty'|'unsupported'|'error';trafficCountersJson:string|null;trafficCountersUpdatedAt:string|null;trafficCountersStatus:'not_requested'|'pending'|'available'|'empty'|'unsupported'|'error';wifiInventoryJson:string|null;wifiInventoryUpdatedAt:string|null;wifiInventoryStatus:'not_requested'|'pending'|'available'|'unsupported'|'error';rpcState:'idle'|'queued'|'awaiting_response';rpcProfile:'igd'|'device2';rpcKind?:'device_info'|'hosts_count'|'hosts'|'traffic'|'wifi';rpcStartedAt:string|null;evidence?:Evidence};
type IssuedConnection={id:string;routerProfileId:string;acsUrl:string;username:string;password:string;expiresAt:string};
const API_BASE=getApiBase();
const TRAFFIC_HISTORY_KEY='routerguard-traffic-history-v1';
type WifiCount={reportedCount:number;boundedCount:number;truncated:boolean};
type WifiInventory={dataModel:'TR-181 Device.WiFi'|'TR-098 InternetGatewayDevice';radios:WifiCount|null;ssids:WifiCount|null;accessPoints:WifiCount|null;wlanConfigurations?:WifiCount|null;partial:boolean};
function parseWifiInventory(snapshotJson:string|null):WifiInventory|null{
 try{
  const parsed=JSON.parse(snapshotJson||'null') as WifiInventory|null;
  if(!parsed||(parsed.dataModel!=='TR-181 Device.WiFi'&&parsed.dataModel!=='TR-098 InternetGatewayDevice'))return null;
  return parsed;
 }catch{return null;}
}
function formatWifiCount(count:WifiCount|null):string{
 if(!count)return 'Not reported';
 return String(count.reportedCount)+(count.truncated?' (display capped at '+count.boundedCount+')':'');
}
type TrafficHistorySample={observedAt:string;interfaces:Array<{index:number;name:string;txBytesPerSecond:string|null;rxBytesPerSecond:string|null;rateStatus:string}>};
const MAX_TRAFFIC_CHART_GAP_MS=2*60*1000;
function getTrafficInterfaceMetadata(snapshotJson:string|null):Array<{index:number;name:string}>{
 try{
  const parsed=JSON.parse(snapshotJson||'{}') as {interfaces?:Array<{index:number;name:string}>};
  if(!Array.isArray(parsed.interfaces))return [];
  const candidates=parsed.interfaces.filter(item=>item&&Number.isInteger(item.index)&&item.index>0&&typeof item.name==='string'&&item.name.trim()).map(item=>({index:item.index,name:item.name.trim()}));
  const indexCounts=new Map<number,number>();
  const nameCounts=new Map<string,number>();
  for(const item of candidates){
   indexCounts.set(item.index,(indexCounts.get(item.index)??0)+1);
   nameCounts.set(item.name,(nameCounts.get(item.name)??0)+1);
  }
  return candidates.filter(item=>indexCounts.get(item.index)===1&&nameCounts.get(item.name)===1);
 }catch{return [];}
}
function trafficLinePoints(samples:TrafficHistorySample[],interfaceIndex:number,interfaceName:string,field:'txBytesPerSecond'|'rxBytesPerSecond'):string[]{
 if(!interfaceName.trim())return [];
 const values=samples.map(sample=>{
  const item=sample.interfaces.find(entry=>entry.index===interfaceIndex&&entry.name===interfaceName);
  if(!item||item.rateStatus!=='available')return null;
  const raw=item[field];
  if(typeof raw!=='string'||!/^\\d+$/.test(raw))return null;
  const value=Number(raw);
  return Number.isFinite(value)?value:null;
 });
 const valid=values.filter((value):value is number=>value!==null);
 const timestamps=samples.map(sample=>Date.parse(sample.observedAt));
 const validTimestamps=timestamps.filter(Number.isFinite);
 if(valid.length<2||validTimestamps.length<2||values.length<2)return [];
 const max=Math.max(1,...valid);
 const first=Math.min(...validTimestamps),last=Math.max(...validTimestamps),span=Math.max(1,last-first);
 const segments:string[][]=[];
 let segment:string[]=[];
 let previousTimestamp:number|null=null;
 values.forEach((value,index)=>{
  const timestamp=timestamps[index];
  if(value===null||!Number.isFinite(timestamp)){
   if(segment.length>=2)segments.push(segment);
   segment=[];
   previousTimestamp=null;
   return;
  }
  if(previousTimestamp!==null&&timestamp-previousTimestamp>MAX_TRAFFIC_CHART_GAP_MS){
   if(segment.length>=2)segments.push(segment);
   segment=[];
  }
  segment.push(`${((timestamp-first)/span)*600},${110-(value/max)*100}`);
  previousTimestamp=timestamp;
 });
 if(segment.length>=2)segments.push(segment);
 return segments.map(points=>points.join(' '));
}

function persistLocalTrafficHistory(enrollments:Enrollment[]){
 try{
  const now=Date.now();
  const activeEnrollments=enrollments.filter(item=>item.status!=='revoked'&&new Date(item.expiresAt).getTime()>now);
  const activeIds=activeEnrollments.map(item=>item.id);
  const raw=window.localStorage.getItem(TRAFFIC_HISTORY_KEY);
  const history=readLocalTrafficHistory(raw,activeIds,now);
  for(const enrollment of activeEnrollments){
   if(!enrollment.trafficCountersJson||!enrollment.trafficCountersUpdatedAt)continue;
   let snapshot:{interfaces?:Array<{index:number;name:string;txBytesPerSecond?:string|null;rxBytesPerSecond?:string|null;rateStatus?:string}>};
   try{snapshot=JSON.parse(enrollment.trafficCountersJson) as typeof snapshot;}catch{continue;}
   if(!Array.isArray(snapshot.interfaces))continue;
   const sample=normalizeTrafficHistorySample({
    observedAt:enrollment.trafficCountersUpdatedAt,
    interfaces:snapshot.interfaces.map(item=>({
     index:item.index,
     name:item.name,
     txBytesPerSecond:item.txBytesPerSecond??null,
     rxBytesPerSecond:item.rxBytesPerSecond??null,
     rateStatus:item.rateStatus||'baseline'
    }))
   },now);
   if(!sample)continue;
   const samples=history[enrollment.id]??[];
   const mergedSamples=[...samples.filter(existing=>existing.observedAt!==sample.observedAt),sample]
    .sort((left,right)=>Date.parse(left.observedAt)-Date.parse(right.observedAt));
   history[enrollment.id]=mergedSamples.slice(-288);
  }
  window.localStorage.setItem(TRAFFIC_HISTORY_KEY,JSON.stringify(history));
 }catch{/* Local history is optional; router monitoring must keep working if storage is unavailable. */}
}

export default function RouterCwmpEnrollment({profileId,manufacturer,model,mfaEnabled}:{profileId:string;manufacturer:string;model:string;mfaEnabled:boolean}){
 const [serialNumber,setSerialNumber]=useState('');
 const [confirmed,setConfirmed]=useState(false);
 const [acsEditableConfirmed,setAcsEditableConfirmed]=useState(false);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('TR-069 may connect this router to RouterGuard without a PC agent or extra gateway, if editable ACS settings are available.');
 const [statusError,setStatusError]=useState('');
 const [issued,setIssued]=useState<IssuedConnection|null>(null);
 const huaweiConnectionRequestRequired=manufacturer.trim().toLowerCase()==='huawei'&&model.trim().toLowerCase().includes('hs8145c5');
 const [enrollments,setEnrollments]=useState<Enrollment[]>([]);
 const [trafficHistoryCount,setTrafficHistoryCount]=useState(0);
 const [trafficHistorySamples,setTrafficHistorySamples]=useState<TrafficHistorySample[]>([]);
 const [cwmpIntegrationId,setCwmpIntegrationId]=useState('');
 const supported=Boolean(cwmpIntegrationId);
 useEffect(()=>{
  let cancelled=false;
  setCwmpIntegrationId('');
  if(!API_BASE||!manufacturer.trim()||!model.trim())return;
  fetch(API_BASE+'/api/router-integrations',{credentials:'omit',cache:'no-store'})
   .then(async response=>{if(!response.ok)throw new Error('integration_registry_unavailable');return response.json();})
   .then(data=>{
    if(cancelled||!Array.isArray(data?.integrations))return;
    const exact=data.integrations.find((item:{id?:unknown;manufacturer?:unknown;models?:unknown;managementChannels?:unknown})=>
     typeof item.id==='string'&&typeof item.manufacturer==='string'&&item.manufacturer.trim().toLowerCase()===manufacturer.trim().toLowerCase()&&
     Array.isArray(item.models)&&item.models.some((candidate:unknown)=>typeof candidate==='string'&&candidate!=='*'&&candidate.trim().toLowerCase()===model.trim().toLowerCase())&&
     Array.isArray(item.managementChannels)&&item.managementChannels.some((channel:{protocol?:unknown;mode?:unknown;state?:unknown})=>channel.protocol==='cwmp_tr069'&&channel.mode==='device_initiated'&&channel.state!=='unsupported')
    );
    if(exact&&typeof exact.id==='string')setCwmpIntegrationId(exact.id);
   })
   .catch(()=>{if(!cancelled)setCwmpIntegrationId('');});
  return()=>{cancelled=true;};
 },[manufacturer,model]);
 const loadStatus=useCallback(async()=>{
  if(!API_BASE||!mfaEnabled)return;
  try{
   const response=await fetch(API_BASE+'/api/router/cwmp/enrollments',{credentials:'include',cache:'no-store'});
   const data=await response.json().catch(()=>({}));
   if(!response.ok){
    const serverMessage=typeof data?.error==='string'?data.error:'';
    if(response.status===401){setEnrollments([]);setIssued(null);setStatusError('Your verified session is no longer available. Sign in again to view router connection status.');}
    else if(response.status===403){setEnrollments([]);setIssued(null);setStatusError(serverMessage||'Router connection status is restricted. Verify your account access and authenticator MFA.');}
    else{setEnrollments([]);setStatusError(serverMessage||'Router connection status could not be refreshed. Try again shortly.');}
    return;
   }
   if(!Array.isArray(data.enrollments)){
    setEnrollments([]);
    setStatusError('Router connection status returned an invalid response. Try refreshing.');
    return;
   }
   persistLocalTrafficHistory(data.enrollments as Enrollment[]);
   setEnrollments(data.enrollments as Enrollment[]);
   setStatusError('');
  }catch{
   setEnrollments([]);
   setStatusError('Router connection status could not be reached. Check your internet connection and try refreshing.');
  }
 },[mfaEnabled]);
 useEffect(()=>{
  const active=enrollments.find(item=>item.routerProfileId===profileId&&item.status!=='revoked'&&new Date(item.expiresAt).getTime()>Date.now());

  if(!active){setTrafficHistoryCount(0);setTrafficHistorySamples([]);return;}
  try{
   const raw=window.localStorage.getItem(TRAFFIC_HISTORY_KEY);
   const history=readLocalTrafficHistory(raw,[active.id],Date.now());
   const samples=history[active.id]??[];
   setTrafficHistoryCount(samples.length);
   setTrafficHistorySamples(samples);
  }catch{setTrafficHistoryCount(0);setTrafficHistorySamples([]);}
 },[enrollments,profileId]);
 useEffect(()=>{
  if(!mfaEnabled){setEnrollments([]);setIssued(null);setSerialNumber('');setConfirmed(false);setAcsEditableConfirmed(false);setStatusError('');return;}
  void loadStatus();
  const refreshWhenVisible=()=>{if(document.visibilityState==='visible')void loadStatus();};
  const timer=window.setInterval(()=>{if(document.visibilityState==='visible')void loadStatus();},30000);
  document.addEventListener('visibilitychange',refreshWhenVisible);
  return()=>{window.clearInterval(timer);document.removeEventListener('visibilitychange',refreshWhenVisible);};
 },[loadStatus,mfaEnabled]);
 useEffect(()=>{setIssued(null);setSerialNumber('');setConfirmed(false);setAcsEditableConfirmed(false);setStatusError('');setMessage('TR-069 may connect this router to RouterGuard without a PC agent or extra gateway, if editable ACS settings are available.');},[profileId,manufacturer,model]);
 async function createEnrollment(){
  if(!API_BASE||!profileId||!supported||!confirmed||!acsEditableConfirmed||!mfaEnabled)return;
  setBusy(true);setMessage('Creating a unique one-time router credential. This action does not change router settings.');
  try{
   const response=await fetch(API_BASE+'/api/router/cwmp/enrollments',{method:'POST',credentials:'include',headers:{'content-type':'application/json'},body:JSON.stringify({routerProfileId:profileId,integrationId:cwmpIntegrationId,manufacturer,model,serialNumber:serialNumber.trim(),ownerConfirmed:true,acsEditableConfirmed:true})});
   const data=await response.json().catch(()=>({}));
   if(!response.ok||!data?.connection?.password)throw new Error(data?.error||'Could not create the router connection.');
   setIssued({id:data.enrollment.id,routerProfileId:profileId,acsUrl:data.connection.acsUrl,username:data.connection.username,password:data.connection.password,expiresAt:data.connection.expiresAt||data.enrollment.expiresAt});
   setMessage('Credentials generated. Copy them into the router’s TR-069 / CWMP / ACS settings only if that section is under your control.');
   await loadStatus();
  }catch(error){setMessage(error instanceof Error?error.message:'Could not create the router connection.');}
  finally{setBusy(false);}
 }
 async function revoke(id:string){
  if(!API_BASE||!window.confirm('Revoke this RouterGuard ACS credential? The router will stop authenticating to this ACS.'))return;
  setBusy(true);
  try{const response=await fetch(API_BASE+'/api/router/cwmp/enrollments/revoke',{method:'POST',credentials:'include',headers:{'content-type':'application/json'},body:JSON.stringify({enrollmentId:id})});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data?.error||'Could not revoke the connection.');if(issued?.id===id)setIssued(null);setMessage('The selected RouterGuard ACS credential was revoked.');await loadStatus();}
  catch(error){setMessage(error instanceof Error?error.message:'Could not revoke the connection.');}
  finally{setBusy(false);}
 }
 async function copy(value:string){try{await navigator.clipboard.writeText(value);setMessage('Copied.');}catch{setMessage('Clipboard access is blocked. Select and copy the value manually.');}}
 if(!supported||!profileId)return null;
 const active=enrollments.find(item=>item.routerProfileId===profileId&&item.status!=='revoked'&&new Date(item.expiresAt).getTime()>Date.now());
 const wifiInventory=parseWifiInventory(active?.wifiInventoryJson??null);
 return <section style={{display:'grid',gap:10,padding:14,border:'1px solid var(--border,#334155)',borderRadius:12,marginBottom:14}}>
  <div style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap'}}><ShieldCheck size={17}/><b>Customer-side secure router connection (TR-069)</b><span style={{fontSize:12,opacity:.75}}>No PC agent / no extra gateway</span></div>
  <p style={{margin:0,fontSize:13}}>The router’s own CWMP client initiates outbound HTTPS to RouterGuard. This is a management connection, not an inline traffic gateway. Exact model/firmware support and editable ACS settings are not yet verified.</p>
  {manufacturer.trim().toLowerCase()==='huawei'&&model.trim().toLowerCase().includes('hs8145c5')&&<>
   <HuaweiConfigPreflight/>
   <div role="note" style={{padding:10,borderRadius:8,border:'1px solid var(--border,#64748b)',fontSize:12}}><b>Backup and connection are separate.</b> Keep your saved XML backup privately as a recovery copy; it is not an ACS credential and RouterGuard will not restore or apply it. To attempt a connection, use the ACS credentials generated below and enter them in the router’s TR-069 / CWMP / ACS page only if that page is editable and under your control. The backup itself cannot connect the router.</div>
  </>}
  {!mfaEnabled&&<div role="status" style={{padding:10,borderRadius:8,background:'var(--surface-2,rgba(148,163,184,.10))'}}>Enable authenticator-based two-factor authentication in Settings before creating or viewing CWMP enrollment credentials.</div>}
  {mfaEnabled&&active&&<div role="status" style={{padding:10,borderRadius:8,background:'var(--surface-2,rgba(148,163,184,.10))'}}>
   <b>ACS status: {active.status==='connected'?'CWMP credential authenticated; identity evidence assessed separately':'Waiting for the router to contact RouterGuard'}</b>
   <div aria-label="CWMP identity evidence" style={{marginTop:8,padding:9,borderRadius:8,border:'1px solid var(--border,#64748b)'}}>
    <b style={{fontSize:13}}>Router identity evidence: {active.evidence?.channelStatus==='authenticated_fresh'?'Fresh authenticated evidence':'Not verified / needs attention'}</b>
    <div style={{fontSize:12,marginTop:4}}>Identity evidence: {active.evidence?.identityEvidence==='router_reported_identity_authenticated'?'Router-reported identity authenticated':'Incomplete'}</div>
    <div style={{fontSize:12,marginTop:4}}>Router ownership: Not verified</div>
    <div style={{fontSize:12,marginTop:4}}>Router control: Not authorized</div>
    <div style={{fontSize:12,marginTop:4}}>Read-only DeviceInfo complete: {active.evidence?.deviceInfoComplete?'Yes':'No'}</div>
    {active.evidence?.observedAt&&<div style={{fontSize:12,marginTop:4}}>Evidence observed: {new Date(active.evidence.observedAt).toLocaleString()}</div>}
    {(!active.evidence||active.evidence.channelStatus!=='authenticated_fresh')&&<ul style={{margin:'6px 0 0',paddingLeft:18,fontSize:12}}>{(active.evidence?.reasons?.length?active.evidence.reasons:['Evidence assessment is not available. Refresh status to try again.']).map((reason,index)=><li key={index}>{reason}</li>)}</ul>}
   </div>
   {active.serialNumber&&<div style={{fontSize:12,marginTop:4}}>Router-reported serial: {active.serialNumber}</div>}
   {active.lastInformAt&&<div style={{fontSize:12,marginTop:4}}>Last contact: {new Date(active.lastInformAt).toLocaleString()}</div>}
   <div style={{fontSize:12,marginTop:4}}>Authenticated contact count: {active.informCount}</div>
   <div style={{fontSize:12,marginTop:4}}>Read-only query progress: {active.rpcState==='queued'?'Request queued; waiting for the router to poll the ACS.':active.rpcState==='awaiting_response'?active.rpcKind==='traffic'?'Waiting for the TR-181 Ethernet traffic-counter response.':active.rpcKind==='hosts'?(active.rpcProfile==='device2'?'Waiting for the TR-181 connected-host entries.':'Waiting for the TR-098 connected-host entries.'):active.rpcKind==='hosts_count'?(active.rpcProfile==='device2'?'Waiting for the TR-181 connected-host count.':'Waiting for the TR-098 connected-host count.'):(active.rpcProfile==='device2'?'Waiting for the TR-181 DeviceInfo response.':'Waiting for the TR-098 DeviceInfo response.'):'No read-only RPC is currently pending.'}</div>
   {active.rpcStartedAt&&<div style={{fontSize:12,marginTop:4}}>Current query started: {new Date(active.rpcStartedAt).toLocaleString()}</div>}
   <div style={{fontSize:12,marginTop:4}}>Credential expires: {new Date(active.expiresAt).toLocaleString()}</div>
   {active.deviceInfoJson&&<div style={{marginTop:8,padding:9,borderRadius:8,border:'1px solid var(--border,#64748b)'}}>
    <b style={{fontSize:13}}>Read-only device information</b>
    {Object.entries((()=>{try{return JSON.parse(active.deviceInfoJson||'{}') as Record<string,string>}catch{return {}}})()).map(([key,value])=><div key={key} style={{fontSize:12,marginTop:3}}>{key}: {value}</div>)}
    {active.deviceInfoUpdatedAt&&<small>Updated: {new Date(active.deviceInfoUpdatedAt).toLocaleString()}</small>}
   </div>}
   {active.connectedHostsJson&&<div style={{marginTop:8,padding:9,borderRadius:8,border:'1px solid var(--border,#64748b)'}}>
    <b style={{fontSize:13}}>Connected devices (TR-098 / TR-181 read-only inventory)</b>
     <small>This is a router-reported snapshot from the last authenticated CWMP response, not a live feed. It may be stale until the router contacts the ACS again.</small>
    {(()=>{try{const inventory=JSON.parse(active.connectedHostsJson) as {reportedCount?:number;returnedCount?:number;truncated?:boolean;interfaceIndex?:number;hosts?:Array<{macAddress:string;ipAddress:string;hostName:string;active:boolean|null;interfaceType:string}>};return <div style={{display:'grid',gap:7,marginTop:7}}>
     <small>Router reported: {inventory.reportedCount??0} · Valid entries: {inventory.returnedCount??0}{inventory.truncated?' · Display limited to first 64':''}</small>
     {inventory.interfaceIndex&&<small>TR-098 LAN interface: {inventory.interfaceIndex}</small>}
     {(inventory.hosts??[]).map((host,index)=><div key={host.macAddress||index} style={{padding:7,borderRadius:6,background:'var(--surface-2,rgba(148,163,184,.08))'}}>
      <b style={{fontSize:12}}>{host.hostName||'Unnamed device'}</b>
      <div style={{fontSize:12}}>IP: {host.ipAddress||"Unavailable"} · MAC: {host.macAddress}</div>
      <div style={{fontSize:11,opacity:.8}}>Status: {host.active===null?'Unknown':host.active?'Active':'Inactive'}{host.interfaceType?' · '+host.interfaceType:''}</div>
     </div>)}
    </div>}catch{return <small>Stored inventory could not be displayed safely.</small>}})()}
    {active.connectedHostsUpdatedAt&&<small>Updated: {new Date(active.connectedHostsUpdatedAt).toLocaleString()}</small>}
   </div>}
   {active.connectedHostsStatus==='pending'&&<small>Connected-device inventory: request queued / waiting for router response.</small>}
   {active.connectedHostsStatus==='unsupported'&&<small>Connected-device inventory is unsupported or unavailable on this router’s current TR-098 / TR-181 data model.</small>}
   {active.connectedHostsStatus==='empty'&&<small>Router reported no valid connected-device entries.</small>}
   {active.connectedHostsStatus==='error'&&<small>Connected-device inventory could not be refreshed; it will be retried on a later router session.</small>}
   {active.trafficCountersJson&&<div style={{marginTop:8,padding:9,borderRadius:8,border:'1px solid var(--border,#64748b)'}}>
    <b style={{fontSize:13}}>Ethernet traffic counters (TR-181 read-only snapshot)</b>
    <small>These are cumulative counters reported by the router, not live packet inspection. Upload/download rates are calculated only when two valid snapshots are available. Values are kept as exact decimal strings to preserve 64-bit precision.</small>
    {(()=>{try{const inventory=JSON.parse(active.trafficCountersJson) as {reportedCount?:number;returnedCount?:number;truncated?:boolean;interfaces?:Array<{index:number;name:string;status:string;bytesSent:string|null;bytesReceived:string|null;packetsSent:string|null;packetsReceived:string|null;txBytesPerSecond?:string|null;rxBytesPerSecond?:string|null;rateStatus?:'baseline'|'available'|'counter_reset'|'incomplete'}>;sampleIntervalMs?:number|null};return <div style={{display:'grid',gap:7,marginTop:7}}>
     <small>Router interfaces: {inventory.reportedCount??0} · Valid counter records: {inventory.returnedCount??0}{inventory.truncated?' · Display limited to 16':''}</small>
     {(inventory.interfaces??[]).map(item=><div key={item.index} style={{padding:7,borderRadius:6,background:'var(--surface-2,rgba(148,163,184,.08))'}}>
      <b style={{fontSize:12}}>{item.name||'Ethernet interface '+item.index}</b>
      <div style={{fontSize:11,opacity:.8}}>Status: {item.status}</div>
      <div style={{fontSize:12}}>Bytes sent: {item.bytesSent??'Unavailable'} · Bytes received: {item.bytesReceived??'Unavailable'}</div>
      <div style={{fontSize:12}}>Packets sent: {item.packetsSent??'Unavailable'} · Packets received: {item.packetsReceived??'Unavailable'}</div>
      <div style={{fontSize:12}}>Upload: {item.txBytesPerSecond===null||item.txBytesPerSecond===undefined?'Calculating baseline':item.txBytesPerSecond+' B/s'} · Download: {item.rxBytesPerSecond===null||item.rxBytesPerSecond===undefined?'Calculating baseline':item.rxBytesPerSecond+' B/s'}</div>
      <small>{item.rateStatus==='available'?'Rate derived from two authenticated snapshots':item.rateStatus==='counter_reset'?'Counter reset detected; waiting for a new baseline':item.rateStatus==='incomplete'?'Rate unavailable because a counter is missing':'Waiting for a second valid sample'}{inventory.sampleIntervalMs? ' · Sample interval: '+Math.round(inventory.sampleIntervalMs/1000)+'s':''}</small>
     </div>)}
    </div>}catch{return <small>Traffic snapshot could not be displayed safely.</small>}})()}
    {active.trafficCountersUpdatedAt&&<small>Updated: {new Date(active.trafficCountersUpdatedAt).toLocaleString()}</small>}
    <small>Browser-local history: {trafficHistoryCount} snapshots retained for up to 24 hours (maximum 288). This history is not uploaded to RouterGuard storage.</small>
    <div style={{marginTop:10,padding:10,borderRadius:8,border:'1px solid var(--border,rgba(148,163,184,.25))'}}>
     <b>Wi-Fi inventory · read-only</b>
     {active?.wifiInventoryStatus==='pending'&&<div>Waiting for router-reported Wi-Fi capability counts.</div>}
     {active?.wifiInventoryStatus==='unsupported'&&<div>Standard TR-181 Wi-Fi counts were not reported by this router.</div>}
     {active?.wifiInventoryStatus==='error'&&<div>Wi-Fi inventory request failed; it can retry on a later router session.</div>}
     {wifiInventory&&<div style={{fontSize:12,marginTop:5}}>
      <div>Data model: {wifiInventory.dataModel}</div>
      {wifiInventory.dataModel==='TR-098 InternetGatewayDevice'
       ? <div>WLAN configurations: {formatWifiCount(wifiInventory.wlanConfigurations??null)}</div>
       : <div>Radios: {formatWifiCount(wifiInventory.radios)} · SSIDs: {formatWifiCount(wifiInventory.ssids)} · Access points: {formatWifiCount(wifiInventory.accessPoints)}</div>}
      {wifiInventory.partial&&<div>Partial inventory: some count parameters were not reported.</div>}
     </div>}
     {active?.wifiInventoryUpdatedAt&&<small>Last Wi-Fi snapshot: {new Date(active.wifiInventoryUpdatedAt).toLocaleString()}</small>}
     <small>Counts only; no Wi-Fi password, security key, SSID name or configuration is requested or stored.</small>
    </div>
    {trafficHistorySamples.length>1&&getTrafficInterfaceMetadata(active.trafficCountersJson).map(item=>{
     const uploadPoints=trafficLinePoints(trafficHistorySamples,item.index,item.name,'txBytesPerSecond');
     const downloadPoints=trafficLinePoints(trafficHistorySamples,item.index,item.name,'rxBytesPerSecond');
     return <div key={'history-'+item.index} style={{marginTop:9,padding:8,borderRadius:7,background:'var(--surface-2,rgba(148,163,184,.06))'}}>
      <b style={{fontSize:12}}>24-hour rate trend · {item.name||'Interface '+item.index}</b>
      {uploadPoints.length||downloadPoints.length?<svg viewBox="0 0 600 120" role="img" aria-label={'Local upload and download rate trend for '+(item.name||'interface '+item.index)} style={{display:'block',width:'100%',height:100,marginTop:5}}>
       <line x1="0" y1="110" x2="600" y2="110" stroke="currentColor" opacity=".18"/>
       {uploadPoints.map((points,index)=><polyline key={'upload-'+index} points={points} fill="none" stroke="#0ea5e9" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"/>)}
       {downloadPoints.map((points,index)=><polyline key={'download-'+index} points={points} fill="none" stroke="#16a34a" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"/>)}
      </svg>:<small>Collecting at least two valid rate samples for this interface.</small>}
      <small><span style={{color:'#0ea5e9'}}>● Upload</span> · <span style={{color:'#16a34a'}}>● Download</span> · bytes per second</small>
     </div>;
    })}
   </div>}
   {active.trafficCountersStatus==='pending'&&<small>Traffic counters: read-only TR-181 request queued / waiting for the router response.</small>}
   {active.trafficCountersStatus==='unsupported'&&<small>Traffic counters are unavailable: this router did not return supported TR-181 Ethernet statistics.</small>}
   {active.trafficCountersStatus==='empty'&&<small>The router reports no Ethernet interfaces with usable traffic counters.</small>}
   {active.trafficCountersStatus==='error'&&<small>Traffic-counter polling timed out or failed; a later authenticated router session can retry.</small>}
   <small style={{display:'block',marginTop:5}}>RouterGuard tries the legacy TR-098 data model, then one TR-181 Device data-model fallback when the legacy identity response is incomplete or unsupported. Inventory is read-only and best-effort, capped at 64 entries. Ethernet traffic counters are a separate TR-181 cumulative snapshot capped at 16 interfaces; rates, packet inspection, traffic shaping and blocking controls are not enabled.</small>
   <div style={{display:'flex',gap:8,flexWrap:'wrap',marginTop:8}}><button type="button" className="outline" onClick={()=>void loadStatus()} disabled={busy}><RefreshCw size={14}/> Refresh status</button><button type="button" className="outline" onClick={()=>void revoke(active.id)} disabled={busy}><Unplug size={14}/> Revoke</button></div>
  </div>}
  {mfaEnabled&&!active&&<div style={{display:'grid',gap:8}}>
   <label style={{display:'grid',gap:4,fontSize:12}}>Router serial number (required for exact device binding)<input required maxLength={160} value={serialNumber} onChange={event=>setSerialNumber(event.target.value.slice(0,160))} autoComplete="off" placeholder="Enter the serial shown on the router label or admin portal" style={{padding:9,borderRadius:7,border:'1px solid var(--border,#64748b)',background:'transparent',color:'inherit'}}/></label>
   <label style={{display:'flex',gap:8,alignItems:'flex-start',fontSize:12}}><input type="checkbox" checked={confirmed} onChange={event=>setConfirmed(event.target.checked)}/>I administer this router and am authorized to configure its TR-069 / ACS connection.</label>
   <label style={{display:'flex',gap:8,alignItems:'flex-start',fontSize:12}}><input type="checkbox" checked={acsEditableConfirmed} onChange={event=>setAcsEditableConfirmed(event.target.checked)}/>I checked the router page: the ACS URL field is editable and this section is under my control. I will not overwrite provider-managed settings.</label>
   {huaweiConnectionRequestRequired&&<div role="alert" className="safe" style={{margin:0,fontSize:12}}>This HS8145C5 TR-069 page marks both Connection Request fields as required. RouterGuard does not yet provide the ACS-to-router callback or those credentials, so enrollment is paused for this model rather than issuing credentials that cannot safely be entered. Do not Apply partial settings or reuse the ACS credentials in these fields. Continue only after RouterGuard supports the callback or the ISP confirms those fields can be left empty for your firmware.</div>}
   <button type="button" className="outline" onClick={()=>void createEnrollment()} disabled={busy||!confirmed||!acsEditableConfirmed||!serialNumber.trim()||huaweiConnectionRequestRequired}>{busy?'Working…':'Generate RouterGuard ACS credentials'}</button>
  </div>}
  {mfaEnabled&&issued&&issued.routerProfileId===profileId&&<div style={{display:'grid',gap:8,padding:10,border:'1px solid var(--border,#64748b)',borderRadius:8}}>
   <b>Unique RouterGuard credentials — copy now</b>
   {([{label:'ACS URL',value:issued.acsUrl},{label:'ACS username',value:issued.username},{label:'ACS password',value:issued.password}] as const).map(item=><div key={item.label} style={{display:'grid',gap:4}}><small>{item.label}</small><div style={{display:'flex',gap:6}}><input readOnly value={item.value} style={{minWidth:0,flex:1,padding:8,borderRadius:6,border:'1px solid var(--border,#64748b)',background:'transparent',color:'inherit'}}/><button type="button" className="outline" onClick={()=>void copy(item.value)} aria-label={'Copy '+item.label}><Copy size={14}/></button></div></div>)}
   <small>The password is shown only in this page session; RouterGuard stores its hash, not the plaintext password. This credential expires automatically after 90 days. If lost, revoke this enrollment and generate a new one.</small>
   <small>Credential expiry: {new Date(issued.expiresAt).toLocaleString()}</small>
   <div style={{display:'grid',gap:5,fontSize:12,marginTop:4}}><b>Where to enter these values</b><ol style={{margin:'2px 0 0',paddingLeft:20,display:'grid',gap:4}}><li>Open the router’s original administrator portal.</li><li>Find its TR-069, CWMP or ACS settings section.</li><li>Enter only the ACS URL, username and password shown above in the matching ACS fields.</li><li>Save only if you are authorized to manage that section, then return here and wait for the status to update.</li></ol></div>
   <small><b>Connection Request fields are different.</b> RouterGuard currently supports router-initiated HTTPS Inform and read-only polling; it does not generate Connection Request username/password or provide an ACS-to-router callback. Do not copy the ACS credentials into those fields or invent values. If this router requires Connection Request values before Apply, stop and ask the ISP/router administrator for the approved configuration first.</small>
   <small>If the ACS section is missing or locked, do not change unrelated WAN/ISP settings. This method cannot be enabled from RouterGuard alone.</small>
  </div>}
  <div className="safe" style={{margin:0,fontSize:12}}>Do not replace an existing provider-managed ACS URL unless you are authorized and understand the effect. If the ACS fields are locked, this no-install method is unavailable on the current firmware.</div>
  {statusError&&<p role="alert" aria-live="polite" style={{margin:0,fontSize:12}}>{statusError}</p>}
  <p aria-live="polite" style={{margin:0,fontSize:12}}>{message}</p>
 </section>;
}
