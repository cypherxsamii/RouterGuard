import {useMemo,useState} from 'react';
import {Activity,Download,ExternalLink,Network,ShieldCheck} from 'lucide-react';
import type {Capability,RouterIdentity} from './types';
import {identifyAdapter} from './adapters/registry';
import {assessFeatureAccess,type RouterPlan} from './routerAccessPolicy';
import {isPrivateGateway} from './routerGateway';
import {buildRouterManagementUrl} from './routerManagementUrl';
import RouterCwmpTelemetry from './RouterCwmpTelemetry';


export function DevicesPage({gateway,profileId,mfaEnabled}:{gateway:string;profileId:string;mfaEnabled:boolean}){
 const canOpen=isPrivateGateway(gateway);
 return <div className="workspace-feature-page">
  <section className="panel">
   <div className="paneltitle"><div><h2><Network size={17}/> Connected devices</h2><p>Device inventory for the selected router profile.</p></div><span className="pill unknown">Not connected</span></div>
   <div className="empty-router-data"><Network size={25}/><b>No verified device inventory</b><span>RouterGuard has no confirmed device-list integration for this router yet. No sample devices or guessed IP/MAC addresses are shown.</span></div>
   <div className="panelbottom"><span>Read-only · No device changes</span><button type="button" disabled={!canOpen} onClick={()=>{const url=buildRouterManagementUrl(gateway,'auto','','');if(url)window.open(url,'_blank','noopener,noreferrer')}}>Open router device list <ExternalLink size={14}/></button></div>
  </section>
  <RouterCwmpTelemetry profileId={profileId} mfaEnabled={mfaEnabled} view="devices"/>
  <section className="panel"><h2>What becomes available after adapter verification?</h2><ul><li>Connected and disconnected device inventory</li><li>Verified IP and MAC addresses, hostname and connection type</li><li>First-seen and last-seen timestamps where the router exposes them</li><li>Local device labels and owner notes</li><li>Advanced blocking and schedules only with owner approval and supported firmware</li></ul><p className="plan-footnote">Device identity data stays local by default. RouterGuard will not scan other networks or bypass router permissions.</p></section>
 </div>;
}

export function TrafficPage({profileId,mfaEnabled}:{profileId:string;mfaEnabled:boolean}){
 const [range,setRange]=useState('24h');
 return <div className="workspace-feature-page">
  <section className="panel">
   <div className="paneltitle"><div><h2><Activity size={17}/> Live network traffic</h2><p>Verified upload and download telemetry for the selected network.</p></div><label className="field">TIME RANGE<select value={range} onChange={event=>setRange(event.target.value)}><option value="1h">Last hour</option><option value="24h">Last 24 hours</option><option value="7d">Last 7 days</option><option value="30d">Last 30 days</option></select></label></div>
   <div className="empty-router-data"><Activity size={25}/><b>Traffic telemetry is not available</b><span>No supported router counter or monitoring integration is connected. RouterGuard will not fabricate rates, graphs or usage totals.</span></div>
   <div className="traffic-metrics"><div><small>DOWNLOAD</small><b>—</b><span>Waiting for verified counters</span></div><div><small>UPLOAD</small><b>—</b><span>Waiting for verified counters</span></div><div><small>DATA USED</small><b>—</b><span>Selected range: {range}</span></div></div>
  </section>
  <RouterCwmpTelemetry profileId={profileId} mfaEnabled={mfaEnabled} view="traffic"/>
  <section className="panel"><h2>Privacy controls</h2><ul><li>Basic traffic counters are read-only.</li><li>Per-device usage is shown only when the router provides verified counters.</li><li>Packet capture is a separate opt-in Pro capability and must remain local with retention limits.</li><li>No traffic history is uploaded to cloud storage by this page.</li></ul></section>
 </div>;
}

export function CompatibilityPage({router,capabilities,plan='basic'}:{router:RouterIdentity;capabilities:Capability[];plan?:RouterPlan}){
 const available=useMemo(()=>capabilities.filter(item=>item.state==='available').length,[capabilities]);
 const detectedAdapter=useMemo(()=>identifyAdapter(router),[router]);
 function exportReport(){
  const report={format:'routerguard-compatibility-report',version:1,createdAt:new Date().toISOString(),router:{manufacturer:router.manufacturer,model:router.model,firmware:router.firmware||'',confidence:router.confidence},capabilities};
  const blob=new Blob([JSON.stringify(report,null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download='routerguard-compatibility-report.json';link.click();URL.revokeObjectURL(url);
 }
 return <div className="workspace-feature-page">
  <section className="panel">
   <div className="paneltitle"><div><h2><ShieldCheck size={17}/> Router compatibility report</h2><p>Capability status is evaluated against the saved router identity.</p></div><button type="button" className="outline" onClick={exportReport}><Download size={14}/> Export report</button></div>
   <div className="ready"><strong>{available}</strong><span>of {capabilities.length} capabilities verified available</span></div>
   <div className="safe" style={{margin:'12px 0'}}><b>Detected adapter family:</b> {detectedAdapter.label} <span className="pill unknown">Identity {router.confidence}</span><p style={{margin:'6px 0 0'}}>This is a manufacturer/model match from the saved profile, not live router discovery or authentication. Exact hardware revision, firmware, management protocol and owner authorization must still be verified before controls are enabled.</p></div>
   <div className="capability-list">{capabilities.map(item=>{const access=assessFeatureAccess(plan,item);return <div className="caprow" key={item.id}><div><b>{item.label}</b><p>{item.reason}</p><small>Plan access: {access.label}</small></div><span className={'pill '+(access.state==='available'?'available':access.state==='locked'?'unsupported':'unknown')}>{access.label}</span></div>})}</div>
   <p className="plan-footnote">Router profile: {router.manufacturer||'Unknown manufacturer'} {router.model||'· model not supplied'} · Firmware: {router.firmware||'Not supplied'}</p>
  </section>
  <section className="panel"><h2>Verification policy</h2><p>Unknown is not treated as supported. A capability becomes available only after its protocol, model, firmware and permission requirements are verified. Exported report contains router identity and capability status only, never passwords or credentials.</p></section>
 </div>;
}
