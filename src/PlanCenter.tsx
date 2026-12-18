import {LockKeyhole,Mail,Phone,ShieldCheck,Sparkles,Star} from 'lucide-react';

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
 {name:'Advanced',price:'Contact us',tagline:'Practical controls for a supported home or small-office gateway.',icon:Sparkles,locked:true,features:[
  {name:'Per-device allow/block & schedules',detail:'Apply controls only through a verified router or gateway adapter.'},
  {name:'Data quotas & expiry rules',detail:'Enforce usage and time limits at the network gateway, not just in the dashboard.'},
  {name:'Guest network & QR lifecycle',detail:'Manage supported guest access and revoke RouterGuard-issued access codes.'},
  {name:'DNS/domain policy',detail:'Block supported domains using configured DNS or firewall enforcement.'},
  {name:'Speed limits & firewall policies',detail:'Use only controls confirmed by the connected hardware.'},
  {name:'Advanced reports & user roles',detail:'Per-user permissions, audit history and scheduled reports.'}
 ]},
 {name:'Pro',price:'Contact us',tagline:'Advanced security operations and authorized remote management.',icon:Star,locked:true,features:[
  {name:'Packet capture & deep analysis',detail:'Opt-in capture with local retention, size caps and explicit export.'},
  {name:'IDS/IPS integrations',detail:'Threat detection and prevention through supported gateway integrations.'},
  {name:'Advanced firewall & threat automation',detail:'Owner-approved policies with audit trail and rollback where available.'},
  {name:'Secure remote management',detail:'Connect only explicitly enrolled routers through an outbound, authenticated connector.'},
  {name:'Multi-network management',detail:'Separate workspaces, owners, roles and policy boundaries per network.'},
  {name:'Advanced analytics & update channels',detail:'Expanded security reporting and staged adapter/rule updates.'}
 ]}
];
const supportEmail='routerguard.official@gmail.com';
const supportPhone='+923393817860';
const emailHref=`mailto:${supportEmail}?subject=${encodeURIComponent('RouterGuard plan inquiry')}&body=${encodeURIComponent('Hello RouterGuard team,\\n\\nI would like to ask about the Advanced / Pro plan.\\n\\n')}`;
export default function PlanCenter(){
 return <section className="plan-center">
  <div className="plan-intro"><div><span className="eyebrow">PLANS & FEATURE ACCESS</span><h2>Choose your RouterGuard capability tier</h2><p>Basic is free. Advanced and Pro remain visible so you can see what each tier includes.</p></div><span className="current-plan"><ShieldCheck size={15}/> Current plan: Basic · Free</span></div>
  <div className="plan-grid">{tiers.map(t=>{const Icon=t.icon;return <article className={'plan-card '+(t.locked?'locked-plan':'active-plan')} key={t.name}>
   <div className="plan-card-head"><span className="plan-icon"><Icon size={19}/></span>{t.locked?<span className="locked-label"><LockKeyhole size={12}/> Locked</span>:<span className="free-label">ACTIVE PLAN</span>}</div>
   <h3>{t.name}</h3><div className="plan-price">{t.price}</div><p className="plan-tagline">{t.tagline}</p>
   <ul>{t.features.map(f=><li key={f.name}><span className="feature-check">{t.locked?<LockKeyhole size={14}/>:<ShieldCheck size={14}/>}</span><span><b>{f.name}</b><small>{f.detail}</small></span></li>)}</ul>
   {t.locked?<div className="plan-contact-actions"><a className="contact-plan" href={emailHref}><Mail size={14}/> Email us</a><a className="contact-plan secondary-contact" href={`tel:${supportPhone}`}><Phone size={14}/> Call us</a><small>{supportEmail} · {supportPhone}</small></div>:<span className="included-plan">Included in Free plan</span>}
  </article>})}</div>
  <p className="plan-footnote">Plan access controls which RouterGuard features are available. Hardware compatibility is checked separately: a paid tier cannot add a capability the router or gateway does not support. Contact requests go directly to RouterGuard support by email or phone. Never include passwords, router credentials or private network details.</p>
 </section>
}
