import {useEffect,useState} from 'react';
import {LockKeyhole,ShieldCheck,Sparkles,Star,RefreshCw,MessageSquare,KeyRound,CheckCircle2} from 'lucide-react';
import SupportRequestForm from './SupportRequestForm';
import {getApiBase} from './apiBase';
const API=getApiBase();

type Tier = {name:string;price:string;tagline:string;icon:typeof ShieldCheck;features:{name:string;detail:string}[];locked?:boolean};
const tiers:Tier[]=[
 {name:'Basic',price:'Free',tagline:'Essential visibility for one authorized network.',icon:ShieldCheck,features:[
  {name:'Router discovery & authorization',detail:'Identify the local gateway and verify owner-approved access where supported.'},
  {name:'Router status & device inventory',detail:'Show verified device, IP and MAC information when the adapter can retrieve it.'},
  {name:'Basic traffic overview',detail:'Show available usage counters; no fabricated live packet data.'},
  {name:'Compatibility report',detail:'See which capabilities are verified, setup-required or unsupported.'},
  {name:'Basic security notices',detail:'Surface available connection and device alerts.'},
  {name:'Safe defaults & privacy controls',detail:'Read-only by default; no router credentials sent to the cloud.'}
 ]},
 {name:'Advanced',price:'Activation key',tagline:'Practical controls for a supported home or small-office gateway.',icon:Sparkles,locked:true,features:[
  {name:'Per-device allow/block & schedules',detail:'Apply controls only through a verified router or gateway adapter.'},
  {name:'Data quotas & expiry rules',detail:'Enforce usage and time limits at the network gateway, not just in the dashboard.'},
  {name:'Guest network & QR lifecycle',detail:'Manage supported guest access and revoke RouterGuard-issued access codes.'},
  {name:'DNS/domain policy',detail:'Block supported domains using configured DNS or firewall enforcement.'},
  {name:'Speed limits & firewall policies',detail:'Use only controls confirmed by the connected hardware.'},
  {name:'Advanced reports & user roles',detail:'Per-user permissions, audit history and scheduled reports.'}
 ]},
 {name:'Pro',price:'Activation key',tagline:'Advanced security operations and authorized remote management.',icon:Star,locked:true,features:[
  {name:'Packet capture & deep analysis',detail:'Opt-in capture with local retention, size caps and explicit export.'},
  {name:'IDS/IPS integrations',detail:'Threat detection and prevention through supported gateway integrations.'},
  {name:'Advanced firewall & threat automation',detail:'Owner-approved policies with audit trail and rollback where available.'},
  {name:'Secure remote management',detail:'Connect only explicitly enrolled routers through an outbound, authenticated connector.'},
  {name:'Multi-network management',detail:'Separate workspaces, owners, roles and policy boundaries per network.'},
  {name:'Advanced analytics & update channels',detail:'Expanded security reporting and staged adapter/rule updates.'}
 ]}
];
const rank=(plan:string)=>plan==='pro'?2:plan==='advanced'?1:0;
type Entitlement={plan:string;expiresAt:string|null;activationId:string|null;maxRouters?:number};
export default function PlanCenter(){
 const [currentPlan,setCurrentPlan]=useState('basic');const [expiresAt,setExpiresAt]=useState('');const [activationId,setActivationId]=useState('');const [loading,setLoading]=useState(true);const [error,setError]=useState('');const [key,setKey]=useState('');const [redeeming,setRedeeming]=useState(false);const [notice,setNotice]=useState('');
 async function refresh():Promise<string|null>{if(!API){setError('Account service is not configured.');setLoading(false);return null;}setLoading(true);setError('');try{const response=await fetch(API+'/api/account/entitlement',{credentials:'include',cache:'no-store'});const data=await response.json().catch(()=>({error:'Unexpected server response'}));if(!response.ok)throw new Error(data.error||'Could not load plan.');const rawPlan=String(data.plan||'basic').toLowerCase();const effectivePlan=rawPlan==='advanced'||rawPlan==='pro'?rawPlan:'basic';setCurrentPlan(effectivePlan);setExpiresAt(typeof data.expiresAt==='string'?data.expiresAt:'');setActivationId(typeof data.activationId==='string'?data.activationId:'');window.dispatchEvent(new CustomEvent('routerguard:entitlement-updated',{detail:{plan:effectivePlan}}));return effectivePlan;}catch(e){setError(e instanceof Error?e.message:'Could not load plan.');return null;}finally{setLoading(false);}}
 useEffect(()=>{void refresh();},[]);
 async function redeem(event:React.FormEvent<HTMLFormElement>){event.preventDefault();setRedeeming(true);setError('');setNotice('');try{if(!API)throw new Error('Account service is not configured.');const normalized=key.trim().toUpperCase();if(!/^RG-[A-F0-9]{48}$/.test(normalized))throw new Error('Check the activation key format and try again.');const response=await fetch(API+'/api/activation-keys/redeem',{method:'POST',credentials:'include',headers:{'content-type':'application/json'},body:JSON.stringify({key:normalized})});const data=await response.json().catch(()=>({error:'Unexpected server response'}));if(!response.ok)throw new Error(data.error||'Activation key could not be applied.');setKey('');const effectivePlan=await refresh();if(!effectivePlan)throw new Error('Activation succeeded, but the account plan could not be refreshed. Use Refresh plan to confirm access.');setNotice(`Activation successful. Your ${effectivePlan.toUpperCase()} plan is active.`);}catch(e){setError(e instanceof Error?e.message:'Activation key could not be applied.');}finally{setRedeeming(false);}}
 const [requestTier,setRequestTier]=useState('');
 return <section className="plan-center">
  <div className="plan-intro"><div><span className="eyebrow">PLANS & FEATURE ACCESS</span><h2>Choose your RouterGuard capability tier</h2><p>Plans are cumulative: Advanced includes Basic, and Pro includes Basic + Advanced.</p></div><span className="current-plan"><ShieldCheck size={15}/> Current plan: {loading?'Loading…':currentPlan.toUpperCase()+(currentPlan==='basic'?' · Free':'')}</span><button type="button" className="admin-refresh" onClick={()=>void refresh()} disabled={loading}><RefreshCw size={13} className={loading?'is-spinning':''}/>{loading?'Refreshing…':'Refresh plan'}</button></div>
  {error&&<p className="admin-action-error" role="alert">{error}</p>}
  {notice&&<p className="support-success" role="status"><CheckCircle2 size={14}/>{notice}</p>}
  {expiresAt&&<p className="plan-footnote">Your current activation is valid until {new Date(expiresAt).toLocaleString()}.</p>}
  <section className="panel activation-panel"><div className="support-request-heading"><KeyRound size={18}/><div><h3>Apply activation key</h3><p>Enter the key supplied by RouterGuard. The server verifies its status, expiry and usage limits before changing your plan.</p></div></div><form className="activation-form" onSubmit={redeem}><label htmlFor="routerguard-activation-key">Activation key</label><div><input id="routerguard-activation-key" value={key} onChange={event=>setKey(event.target.value.toUpperCase())} placeholder="RG- followed by 48 hexadecimal characters" autoComplete="off" spellCheck={false} maxLength={51} required/><button type="submit" disabled={redeeming||loading||!API||!key.trim()}><KeyRound size={14}/>{redeeming?'Applying…':'Apply key'}</button></div></form><small>Keys are checked securely by the account service. Do not share your key with anyone. Applying a key does not guarantee that every router feature is supported.</small></section>
  <div className="plan-grid">{tiers.map(t=>{const Icon=t.icon;const unlocked=rank(currentPlan)>=rank(t.name.toLowerCase());return <article className={'plan-card '+(unlocked?'active-plan':'locked-plan')} key={t.name}>
   <div className="plan-card-head"><span className="plan-icon"><Icon size={19}/></span>{unlocked?<span className="free-label">{t.name.toUpperCase()===currentPlan.toUpperCase()?'ACTIVE PLAN':'INCLUDED'}</span>:<span className="locked-label"><LockKeyhole size={12}/> Locked</span>}</div>
   <h3>{t.name}</h3><div className="plan-price">{t.price}</div><p className="plan-tagline">{t.tagline}</p>
   <ul>{t.features.map(f=><li key={f.name}><span className="feature-check">{unlocked?<ShieldCheck size={14}/>:<LockKeyhole size={14}/>}</span><span><b>{f.name}</b><small>{f.detail}</small></span></li>)}</ul>
   {!unlocked?<div className="plan-contact-actions"><button type="button" className="contact-plan" onClick={()=>setRequestTier(requestTier===t.name?'':t.name)}><MessageSquare size={14}/> Request {t.name} access</button></div>:<span className="included-plan">Included in your {currentPlan.toUpperCase()} plan</span>}
   {requestTier===t.name&&<SupportRequestForm kind="plan" defaultSubject={`RouterGuard ${t.name} plan inquiry`} title={`Request ${t.name} plan access`}/>}
  </article>})}</div>
  <p className="plan-footnote">Plan entitlement unlocks the features included in your tier. Actual router actions still depend on verified hardware, firmware and permissions. Never include passwords, OTPs or router credentials in a request.</p>
 </section>
}
