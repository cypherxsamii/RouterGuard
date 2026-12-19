import {useEffect,useMemo,useState} from 'react';
import {Download,Shield,ShieldCheck,LockKeyhole,AlertTriangle,CheckCircle2,Info} from 'lucide-react';

type ReviewState=Record<string,boolean>;
const checks=[
 {id:'mfa',title:'Enable multi-factor authentication',detail:'Use an authenticator app for an additional sign-in factor.'},
 {id:'password',title:'Use a unique account password',detail:'Avoid reusing passwords from other websites or services.'},
 {id:'sessions',title:'Review active account sessions',detail:'Sign out sessions or devices you no longer recognize in Account settings.'},
 {id:'router-password',title:'Change the router default password',detail:'Set a strong router-admin password directly on the router vendor page.'},
 {id:'firmware',title:'Check router firmware updates',detail:'Use only firmware intended for the exact router model and hardware revision.'},
 {id:'remote-admin',title:'Review remote administration',detail:'Disable internet-facing router administration unless you explicitly need it.'}
];
const keyFor=(profileId:string)=>'routerguard-security-review:'+profileId;
function readState(profileId:string):ReviewState{try{const raw=localStorage.getItem(keyFor(profileId));const parsed=raw?JSON.parse(raw):{};return parsed&&typeof parsed==='object'&&!Array.isArray(parsed)?parsed as ReviewState:{}}catch{return {}}}
export default function SecurityReviewPage({profileId,plan,mfaEnabled}:{profileId:string;plan:string;mfaEnabled:boolean}){
 const [review,setReview]=useState<ReviewState>({});
 const [message,setMessage]=useState('');
 useEffect(()=>{setReview(profileId?readState(profileId):{});setMessage('');},[profileId]);
 const completed=useMemo(()=>checks.filter(item=>review[item.id]===true).length,[review]);
 function update(id:string,checked:boolean){if(!profileId){setMessage('Select a router profile before saving this review.');return;}const next={...review,[id]:checked};try{localStorage.setItem(keyFor(profileId),JSON.stringify(next));setReview(next);setMessage('Security review saved locally for this router profile.');}catch{setMessage('Could not save the review in browser storage.');}}
 function exportReview(){const report={format:'routerguard-local-security-review',version:1,exportedAt:new Date().toISOString(),routerProfileId:profileId,accountMfaEnabled:mfaEnabled,completedChecks:completed,totalChecks:checks.length,checks:checks.map(item=>({...item,reviewed:review[item.id]===true})),liveThreatDetection:'not-connected',securityEventFeed:'not-available'};const blob=new Blob([JSON.stringify(report,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download='routerguard-security-review.json';link.click();URL.revokeObjectURL(url);setMessage('Security review exported. No router settings were changed.');}
 return <div className="security-review-workspace">
  <section className="panel security-status-panel"><div className="paneltitle"><div><h2><Shield size={17}/> Security status</h2><p>Verified account state and current network integration availability.</p></div><span className="pill unknown">Monitoring unavailable</span></div>
   <div className="security-status-grid">
    <article><LockKeyhole size={18}/><div><b>Account MFA</b><strong>{mfaEnabled?'Enabled':'Not confirmed enabled'}</strong><small>{mfaEnabled?'Authenticator protection is enabled on this account.':'Review two-factor authentication in Settings → Account security.'}</small></div></article>
    <article><ShieldCheck size={18}/><div><b>Router security monitoring</b><strong>Not connected</strong><small>No verified router security-event integration is available for this profile.</small></div></article>
    <article><AlertTriangle size={18}/><div><b>Threat detection</b><strong>Not running</strong><small>No live scan or IDS/IPS telemetry is being collected. No threat count is fabricated.</small></div></article>
   </div>
  </section>
  <section className="panel security-review-list"><div className="paneltitle"><div><h2>Security review checklist</h2><p>Track manual security checks for the selected router profile. Changes here do not configure the router.</p></div><button type="button" className="outline" onClick={exportReview} disabled={!profileId}><Download size={14}/> Export review</button></div>
   <div className="security-progress"><strong>{completed}/{checks.length}</strong><span>checks marked reviewed</span><div><i style={{width:(completed/checks.length*100)+'%'}}/></div></div>
   {!profileId&&<p className="admin-action-error" role="alert">Select or create a router profile to save a separate security review.</p>}
   <div className="security-checks">{checks.map(item=><label key={item.id} className="security-check"><input type="checkbox" checked={review[item.id]===true} disabled={!profileId} onChange={event=>update(item.id,event.target.checked)}/><span><b>{item.title}</b><small>{item.detail}</small></span>{review[item.id]===true&&<CheckCircle2 size={16}/>}</label>)}</div>
  </section>
  <section className="panel security-limits"><div className="paneltitle"><div><h2><Info size={17}/> Detection and response availability</h2><p>Security features are only shown as active when a supported integration is verified.</p></div></div>
   <div className="empty-router-data"><Shield size={23}/><b>No verified security events</b><span>The current Worker does not expose a user-facing security-event feed, and no router threat telemetry is connected. Account security notifications are sent by email; they are not presented here as a live event log.</span></div>
   <p className="plan-footnote">Current plan: {plan.toUpperCase()}. Packet capture, IDS/IPS and firewall automation remain unavailable until a compatible integration and explicit owner approval exist.</p>
  </section>
  {message&&<p className="reset-notice" role="status">{message}</p>}
 </div>;
}
