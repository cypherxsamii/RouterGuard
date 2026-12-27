import {useCallback,useEffect,useState} from 'react';
import {Activity,Network,RefreshCw,Wifi} from 'lucide-react';
import {getApiBase} from './apiBase';

const API_BASE=getApiBase();
type Host={macAddress:string;ipAddress:string;hostName:string;active:boolean|null;interfaceType:string};
type TrafficInterface={index:number;name:string;status:string;bytesSent:string|null;bytesReceived:string|null;packetsSent:string|null;packetsReceived:string|null;txBytesPerSecond?:string|null;rxBytesPerSecond?:string|null;rateStatus?:string};
type WifiCount={reportedCount:number;boundedCount:number;truncated:boolean};
type Wifi={dataModel:string;radios:WifiCount|null;ssids:WifiCount|null;accessPoints:WifiCount|null;wlanConfigurations?:WifiCount|null;partial:boolean};
type WifiMetadata={dataModel:string;radios:Array<{index:number;enable?:boolean|null;status?:string|null;channel?:number|null;frequencyBand?:string|null}>;ssids:Array<{index:number;enable?:boolean|null;status?:string|null}>;accessPoints:Array<{index:number;enable?:boolean|null;status?:string|null}>;wlanConfigurations:Array<{index:number;enable?:boolean|null;status?:string|null;channel?:number|null}>};
type Enrollment={routerProfileId:string;status:string;expiresAt:string;lastInformAt:string|null;evidence?:{channelStatus:string;reasons:string[]};connectedHostsJson:string|null;connectedHostsUpdatedAt:string|null;connectedHostsStatus:string;trafficCountersJson:string|null;trafficCountersUpdatedAt:string|null;trafficCountersStatus:string;wifiInventoryJson:string|null;wifiInventoryUpdatedAt:string|null;wifiInventoryStatus:string;wifiMetadataJson:string|null;wifiMetadataUpdatedAt:string|null;wifiMetadataStatus:string};
function parse<T>(value:string|null):T|null{try{return value?JSON.parse(value) as T:null}catch{return null}}
function dateLabel(value:string|null){const time=value?Date.parse(value):NaN;return Number.isFinite(time)?new Date(time).toLocaleString():'Not reported'}
function isFreshSnapshot(value:string|null,now=Date.now()){const time=value?Date.parse(value):NaN;return Number.isFinite(time)&&time<=now&&now-time<=10*60*1000;}
function countLabel(value:WifiCount|null){return value?String(value.reportedCount)+(value.truncated?' (display capped at '+value.boundedCount+')':''):'Not reported'}
function byteRate(value:string|null|undefined){if(typeof value!=='string'||!/^\d{1,20}$/.test(value))return 'Waiting for second sample';try{const n=BigInt(value);const units=['B/s','KB/s','MB/s','GB/s'];let v=Number(n),i=0;while(v>=1024&&i<units.length-1){v/=1024;i++;}return (i===0?v.toFixed(0):v.toFixed(2))+' '+units[i];}catch{return 'Unavailable';}}
function counter(value:string|null){if(value===null)return 'Unavailable';if(typeof value!=='string'||!/^\d{1,20}$/.test(value))return 'Unavailable';try{return BigInt(value).toLocaleString('en-US')}catch{return 'Unavailable';}}

export default function RouterCwmpTelemetry({profileId,mfaEnabled,view}:{profileId:string;mfaEnabled:boolean;view:'devices'|'traffic'}){
 const [enrollment,setEnrollment]=useState<Enrollment|null>(null);
 const [identityNotice,setIdentityNotice]=useState('');
 const [loading,setLoading]=useState(false);
 const [error,setError]=useState('');
 const [lastRefresh,setLastRefresh]=useState('');
 const refresh=useCallback(async()=>{
  if(!API_BASE||!profileId||!mfaEnabled){setEnrollment(null);setError('');return;}
  setLoading(true);
  try{
   const response=await fetch(API_BASE+'/api/router/cwmp/enrollments',{credentials:'include',cache:'no-store'});
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw new Error(typeof data?.error==='string'?data.error:'Authenticated router telemetry is unavailable.');
   if(!Array.isArray(data?.enrollments))throw new Error('Router telemetry returned an invalid response.');
   const now=Date.now();
   const candidate=(data.enrollments as Enrollment[]).find(item=>item?.routerProfileId===profileId&&item.status==='connected'&&Number.isFinite(Date.parse(item.expiresAt))&&Date.parse(item.expiresAt)>now)??null;
   const informAt=candidate?.lastInformAt?Date.parse(candidate.lastInformAt):Number.NaN;
   const freshInform=Number.isFinite(informAt)&&informAt<=now&&now-informAt<=5*60*1000;
   const identityReady= candidate?.evidence?.channelStatus==='authenticated_fresh'&&freshInform;
   const match=identityReady?candidate:null;
   setEnrollment(match);
   setIdentityNotice(candidate&&!identityReady?(candidate.evidence?.reasons?.join(' ')||'Fresh authenticated router identity evidence is required.'): '');
   setError('');setLastRefresh(new Date().toLocaleTimeString());
  }catch(e){setEnrollment(null);setIdentityNotice('');setError(e instanceof Error?e.message:'Could not refresh router telemetry.');}
  finally{setLoading(false);}
 },[profileId,mfaEnabled]);
 useEffect(()=>{
  setEnrollment(null);setIdentityNotice('');
  void refresh();
  const timer=window.setInterval(()=>{if(document.visibilityState==='visible')void refresh();},30000);
  const visible=()=>{if(document.visibilityState==='visible')void refresh();};
  document.addEventListener('visibilitychange',visible);
  return()=>{window.clearInterval(timer);document.removeEventListener('visibilitychange',visible);};
 },[refresh]);
 const snapshotNow=Date.now();
 const hostsFresh=isFreshSnapshot(enrollment?.connectedHostsUpdatedAt??null,snapshotNow);
 const trafficFresh=isFreshSnapshot(enrollment?.trafficCountersUpdatedAt??null,snapshotNow);
 const wifiFresh=isFreshSnapshot(enrollment?.wifiInventoryUpdatedAt??null,snapshotNow);\n const wifiMetadataFresh=isFreshSnapshot(enrollment?.wifiMetadataUpdatedAt??null,snapshotNow);
 const hosts=hostsFresh?parse<{reportedCount:number;returnedCount:number;truncated:boolean;hosts:Host[]}>(enrollment?.connectedHostsJson??null):null;
 const traffic=trafficFresh?parse<{reportedCount:number;returnedCount:number;truncated:boolean;interfaces:TrafficInterface[]}>(enrollment?.trafficCountersJson??null):null;
 const wifi=wifiFresh?parse<Wifi>(enrollment?.wifiInventoryJson??null):null;\n const wifiMetadata=wifiMetadataFresh?parse<WifiMetadata>(enrollment?.wifiMetadataJson??null):null;
 const evidenceReasons=enrollment?.evidence?.reasons??[];
 const panelStyle={border:'1px solid var(--border,#334155)',borderRadius:9,padding:12,marginTop:12};
 const itemStyle={padding:9,borderRadius:7,background:'var(--surface-2,rgba(148,163,184,.08))',marginTop:7};
 if(!profileId)return <section className="panel"><b>Select a saved router profile</b><p>Router telemetry is matched to a specific profile and is never mixed between routers.</p></section>;
 if(!mfaEnabled)return <section className="panel"><b>Authenticator MFA required</b><p>Enable two-factor authentication before viewing remote router telemetry.</p></section>;
 return <section className="panel" aria-live="polite">
  <div className="paneltitle"><div><h2>{view==='devices'?<><Network size={17}/> Router-reported device inventory</>:<><Activity size={17}/> Router-reported Ethernet traffic</>}</h2><p>Authenticated CWMP snapshots · profile-specific · read-only</p></div><button type="button" className="outline" onClick={()=>void refresh()} disabled={loading}><RefreshCw size={14}/>{loading?'Refreshing…':'Refresh'}</button></div>
  {error&&<p role="alert">{error}</p>}
  {!enrollment&&!error&&<div className="empty-router-data"><Network size={24}/><b>{identityNotice?'Telemetry withheld: router identity evidence is not ready':'No authenticated CWMP enrollment for this profile'}</b><span>{identityNotice||'Open Network overview → Router discovery to set up an authorized TR-069 connection. No sample telemetry is displayed.'}</span></div>}
  {enrollment&&<>
   <div style={panelStyle}><b>Connection evidence: {enrollment.evidence?.channelStatus==='authenticated_fresh'?'Fresh authenticated identity':'Identity evidence not fresh / incomplete'}</b><div style={{fontSize:11,marginTop:4}}>Last authenticated router contact: {dateLabel(enrollment.lastInformAt)}</div><div style={{fontSize:11,marginTop:4}}>Snapshot refresh: {lastRefresh||'—'} · Automatic refresh every 30 seconds while visible</div>{evidenceReasons.length>0&&<ul>{evidenceReasons.map((reason,index)=><li key={index}>{reason}</li>)}</ul>}<small>Router ownership and permission to change settings remain unverified. This page is read-only.</small></div>
   {view==='devices'?<>
    <div style={panelStyle}><div className="paneltitle"><b>Connected hosts · TR-181 / TR-098</b><span className="pill">{enrollment.connectedHostsStatus}</span></div>
     {hosts?<><small>Router reported: {hosts.reportedCount} · Valid rows: {hosts.returnedCount}{hosts.truncated?' · capped at 64':''}</small>{hosts.hosts?.length?hosts.hosts.map((host,index)=><div style={itemStyle} key={host.macAddress||index}><b>{host.hostName||'Unnamed device'}</b><div style={{fontSize:12}}>IP: {host.ipAddress||'Unavailable'} · MAC: {host.macAddress||'Unavailable'}</div><small>{host.active===null?'Activity unknown':host.active?'Active':'Inactive'}{host.interfaceType?' · '+host.interfaceType:''}</small></div>):<p>No valid host rows were returned by the router.</p>}<small>Snapshot updated: {dateLabel(enrollment.connectedHostsUpdatedAt)}</small></>:<p>{enrollment.connectedHostsStatus==='available'||enrollment.connectedHostsStatus==='empty'?'Connected-host snapshot is older than 10 minutes or has an invalid timestamp; waiting for a fresh router poll.':'No connected-host snapshot yet.'} Status: {enrollment.connectedHostsStatus}.</p>}
    </div>
    <div style={panelStyle}><div className="paneltitle"><b><Wifi size={16}/> Wi-Fi inventory counts</b><span className="pill">{enrollment.wifiInventoryStatus}</span></div>
     {wifi? <><div style={{fontSize:12,marginTop:7}}>Data model: {wifi.dataModel}</div>{wifi.dataModel==='TR-098 InternetGatewayDevice'?<div>WLAN configurations: {countLabel(wifi.wlanConfigurations??null)}</div>:<><div>Radios: {countLabel(wifi.radios)} · SSIDs: {countLabel(wifi.ssids)}</div><div>Access points: {countLabel(wifi.accessPoints)}</div></>}{wifi.partial&&<small>Partial inventory: some parameters were not reported.</small>}<small style={{display:'block',marginTop:5}}>Updated: {dateLabel(enrollment.wifiInventoryUpdatedAt)} · Counts only; no SSID names or Wi-Fi credentials.</small></>:<p>{enrollment.wifiInventoryStatus==='available'?'Wi-Fi inventory is older than 10 minutes or has an invalid timestamp; waiting for a fresh router poll.':'Wi-Fi inventory not available yet.'} Status: {enrollment.wifiInventoryStatus}.</p>}
    </div>
    <div style={panelStyle}><div className="paneltitle"><b>Wi-Fi radio and access status</b><span className="pill">{enrollment.wifiMetadataStatus}</span></div>
     {wifiMetadata?<>
      <small>Data model: {wifiMetadata.dataModel} · Updated: {dateLabel(enrollment.wifiMetadataUpdatedAt)}</small>
      {wifiMetadata.radios.length>0?wifiMetadata.radios.map(item=><div style={itemStyle} key={"radio-"+item.index}><b>Radio {item.index}</b><div>Enabled: {item.enable===undefined?'Not reported by router':item.enable===null?'Not reported by router':item.enable?'Yes':'No'}</div><div>Status: {item.status??'Not reported by router'}</div><div>Channel: {item.channel??'Not reported by router'}</div><div>Frequency band: {item.frequencyBand??'Not reported by router'}</div></div>):null}
      {wifiMetadata.wlanConfigurations.length>0?wifiMetadata.wlanConfigurations.map(item=><div style={itemStyle} key={"wlan-"+item.index}><b>WLAN configuration {item.index}</b><div>Enabled: {item.enable===undefined||item.enable===null?'Not reported by router':item.enable?'Yes':'No'}</div><div>Status: {item.status??'Not reported by router'}</div><div>Channel: {item.channel??'Not reported by router'}</div></div>):null}
      {wifiMetadata.ssids.length>0?wifiMetadata.ssids.map(item=><div style={itemStyle} key={"ssid-"+item.index}><b>SSID object {item.index}</b><div>Enabled: {item.enable===undefined||item.enable===null?'Not reported by router':item.enable?'Yes':'No'}</div><div>Status: {item.status??'Not reported by router'}</div></div>):null}
      {wifiMetadata.accessPoints.length>0?wifiMetadata.accessPoints.map(item=><div style={itemStyle} key={"ap-"+item.index}><b>Access point {item.index}</b><div>Enabled: {item.enable===undefined||item.enable===null?'Not reported by router':item.enable?'Yes':'No'}</div><div>Status: {item.status??'Not reported by router'}</div></div>):null}
      {!wifiMetadata.radios.length&&!wifiMetadata.wlanConfigurations.length&&!wifiMetadata.ssids.length&&!wifiMetadata.accessPoints.length?<p>Not reported by router.</p>:null}
      <small>Only operational status is collected. SSID names, passwords and security keys are never requested.</small>
     </>:<p>{enrollment.wifiMetadataStatus==='available'?'Wi-Fi metadata is older than 10 minutes or has an invalid timestamp; waiting for a fresh router poll.':enrollment.wifiMetadataStatus==='unsupported'?'This router did not support the requested Wi-Fi metadata.':'Wi-Fi radio metadata not reported yet.'} Status: {enrollment.wifiMetadataStatus}.</p>}
    </div>
   </>:<div style={panelStyle}><div className="paneltitle"><b>Ethernet interface counters · TR-181</b><span className="pill">{enrollment.trafficCountersStatus}</span></div>
    {traffic?<><small>Router reported: {traffic.reportedCount} · Valid interfaces: {traffic.returnedCount}{traffic.truncated?' · capped at 16':''}</small>{traffic.interfaces?.map(item=><div style={itemStyle} key={item.index}><b>{item.name||'Interface '+item.index}</b><small style={{display:'block'}}>Link: {item.status}</small><div style={{fontSize:12,marginTop:5}}>Upload: {byteRate(item.txBytesPerSecond)} · Download: {byteRate(item.rxBytesPerSecond)}</div><div style={{fontSize:11}}>Bytes sent: {counter(item.bytesSent)} · received: {counter(item.bytesReceived)}</div><div style={{fontSize:11}}>Packets sent: {counter(item.packetsSent)} · received: {counter(item.packetsReceived)}</div><small>{item.rateStatus==='available'?'Rates calculated from two authenticated cumulative samples':item.rateStatus==='counter_reset'?'Counter reset; a new baseline is required':item.rateStatus==='incomplete'?'Rate unavailable: one or more counters are missing':'Waiting for a second valid sample'}</small></div>)}<small style={{display:'block',marginTop:6}}>Snapshot updated: {dateLabel(enrollment.trafficCountersUpdatedAt)}</small></>:<p>{enrollment.trafficCountersStatus==='available'||enrollment.trafficCountersStatus==='empty'?'Ethernet counter snapshot is older than 10 minutes or has an invalid timestamp; waiting for a fresh router poll.':'No Ethernet counter snapshot yet.'} Status: {enrollment.trafficCountersStatus}.</p>}
    <p className="plan-footnote">These are router-reported interface totals, not per-device attribution, packet inspection or a bandwidth-shaping control.</p>
   </div>}
  </>}
 </section>;
}
