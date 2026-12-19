import {useMemo,useState} from 'react';
import {Activity,Download,ExternalLink,Network,ShieldCheck,Wifi} from 'lucide-react';
import type {Capability,RouterIdentity} from './types';

function isPrivateGateway(value:string):boolean{
 const parts=value.split('.');
 return parts.length===4&&parts.every(part=>/^\\d{1,3}$/.test(part)&&Number(part)<=255)&&(parts[0]==='10'||(parts[0]==='192'&&parts[1]==='168')||(parts[0]==='172'&&Number(parts[1])>=16&&Number(parts[1])<=31));
}

export function DevicesPage({gateway}:{gateway:string}){
 const canOpen=isPrivateGateway(gateway);
 return <div className="workspace-feature-page">
  <section className="panel">
   <div className="paneltitle"><div><h2><Network size={17}/> Connected devices</h2><p>Device inventory for the selected router profile.</p></div><span className="pill unknown">Not connected</span></div>
   <div className="empty-router-data"><Network size={25}/><b>No verified device inventory</b><span>RouterGuard has no confirmed device-list integration for this router yet. No sample devices or guessed IP/MAC addresses are shown.</span></div>
   <div className="panelbottom"><span>Read-only · No device changes</span><button type="button" disabled={!canOpen} onClick={()=>window.open('http://'+gateway,'_blank','noopener,noreferrer')}>Open router device list <ExternalLink size={14}/></button></div>
  </section>
  <section className="panel"><h2>What becomes available after adapter verification?</h2><ul><li>Connected and disconnected device inventory</li><li>Verified IP and MAC addresses, hostname and connection type</li><li>First-seen and last-seen timestamps where the router exposes them</li><li>Local device labels and owner notes</li><li>Advanced blocking and schedules only with owner approval and supported firmware</li></ul><p className="plan-footnote">Device identity data stays local by default. RouterGuard will not scan other networks or bypass router permissions.</p></section>
 </div>;
}

export function TrafficPage(){
 const [range,setRange]=useState('24h');
 return <div className="workspace-feature-page">
  <section className="panel">
   <div className="paneltitle"><div><h2><Activity size={17}/> Live network traffic</h2><p>Verified upload and download telemetry for the selected network.</p></div><label className="field">TIME RANGE<select value={range} onChange={event=>setRange(event.target.value)}><option value="1h">Last hour</option><option value="24h">Last 24 hours</option><option value="7d">Last 7 days</option><option value="30d">Last 30 days</option></select></label></div>
   <div className="empty-router-data"><Activity size={25}/><b>Traffic telemetry is not available</b><span>No supported router counter or monitoring integration is connected. RouterGuard will not fabricate rates, graphs or usage totals.</span></div>
   <div className="traffic-metrics"><div><small>DOWNLOAD</small><b>—</b><span>Waiting for verified counters</span></div><div><small>UPLOAD</small><b>—</b><span>Waiting for verified counters</span></div><div><small>DATA USED</small><b>—</b><span>Selected range: {range}</span></div></div>
  </section>
  <section className="panel"><h2>Privacy controls</h2><ul><li>Basic traffic counters are read-only.</li><li>Per-device usage is shown only when the router provides verified counters.</li><li>Packet capture is a separate opt-in Pro capability and must remain local with retention limits.</li><li>No traffic history is uploaded to cloud storage by this page.</li></ul></section>
 </div>;
}

export function CompatibilityPage({router,capabilities}:{router:RouterIdentity;capabilities:Capability[]}){
 const available=useMemo(()=>capabilities.filter(item=>item.state==='available').length,[capabilities]);
 function exportReport(){
  const report={format:'routerguard-compatibility-report',version:1,createdAt:new Date().toISOString(),router:{manufacturer:router.manufacturer,model:router.model,firmware:router.firmware||'',confidence:router.confidence},capabilities};
  const blob=new Blob([JSON.stringify(report,null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download='routerguard-compatibility-report.json';link.click();URL.revokeObjectURL(url);
 }
 return <div className="workspace-feature-page">
  <section className="panel">
   <div className="paneltitle"><div><h2><ShieldCheck size={17}/> Router compatibility report</h2><p>Capability status is evaluated against the saved router identity.</p></div><button type="button" className="outline" onClick={exportReport}><Download size={14}/> Export report</button></div>
   <div className="ready"><strong>{available}</strong><span>of {capabilities.length} capabilities verified available</span></div>
   <div className="capability-list">{capabilities.map(item=><div className="caprow" key={item.id}><div><b>{item.label}</b><p>{item.reason}</p></div><span className={'pill '+item.state}>{({available:'Available',requires_setup:'Setup needed',unsupported:'Unsupported',unknown:'Not verified'} as const)[item.state]}</span></div>)}</div>
   <p className="plan-footnote">Router profile: {router.manufacturer||'Unknown manufacturer'} {router.model||'· model not supplied'} · Firmware: {router.firmware||'Not supplied'}</p>
  </section>
  <section className="panel"><h2>Verification policy</h2><p>Unknown is not treated as supported. A capability becomes available only after its protocol, model, firmware and permission requirements are verified. Exported report contains router identity and capability status only, never passwords or credentials.</p></section>
 </div>;
}
