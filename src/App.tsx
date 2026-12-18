import {useMemo,useState} from 'react';
import {Activity,AlertTriangle,ArrowUpRight,Check,ChevronDown,CircleHelp,Cpu,Globe,HardDrive,Info,LayoutDashboard,LockKeyhole,Network,Router,Settings,Shield,ShieldCheck,Signal,Wifi,X,Sun,Moon} from 'lucide-react';
import {assessCapabilities} from './adapters/registry';
import PlanCenter from './PlanCenter';
import DefaultSettings from './DefaultSettings';
import AccountSecurity from './AccountSecurity';
import AboutPage from './AboutPage';
import ContactPage from './ContactPage';
import RouterProfileVault from './RouterProfileVault';
import type {RouterIdentity,Capability} from './types';

const seed:RouterIdentity={manufacturer:'',model:'',firmware:'',confidence:'unknown'};
type LocalRouterProfile={id:string;gateway:string;manufacturer:string;model:string;firmware:string};
function readSavedProfiles():LocalRouterProfile[]{try{const value=localStorage.getItem('routerguard-router-profiles');const parsed=value?JSON.parse(value):[];return Array.isArray(parsed)?parsed.filter(p=>p&&typeof p.id==='string'&&typeof p.gateway==='string'):[]}catch{return []}}
function isPrivateGateway(value:string):boolean{const parts=value.split('.');return parts.length===4&&parts.every(part=>/^\d{1,3}$/.test(part)&&Number(part)<=255)&&(parts[0]==='10'||(parts[0]==='192'&&parts[1]==='168')||(parts[0]==='172'&&Number(parts[1])>=16&&Number(parts[1])<=31))}
const nav=[['Overview',LayoutDashboard],['Devices',Network],['Live traffic',Activity],['DNS insights',Globe],['Security',Shield],['Router compatibility',Router],['Plans & access',LockKeyhole],['Settings',Settings],['About',Info],['Contact Us',CircleHelp]] as const;
const contactEmail='routerguard.official@gmail.com';
const contactPhone='+923393817860';
const contactHref=`mailto:${contactEmail}?subject=${encodeURIComponent('RouterGuard support inquiry')}`;
function Pill({state}:{state:Capability['state']}){return <span className={'pill '+state}>{({available:'Available',requires_setup:'Setup needed',unsupported:'Unsupported',unknown:'Not verified'} as const)[state]}</span>}
function LockedPage({title,tier,description,features}:{title:string;tier:string;description:string;features:string[]}){return <section className="panel locked-feature-page"><div className="locked-feature-icon"><LockKeyhole size={22}/></div><span className="eyebrow">{tier.toUpperCase()} PLAN FEATURE</span><h2>{title}</h2><p>{description}</p><ul>{features.map(x=><li key={x}>{x}</li>)}</ul><div className="plan-contact-actions"><a className="contact-plan" href={contactHref}>Email support <span>↗</span></a><a className="contact-plan secondary-contact" href={`tel:${contactPhone}`}>Call +92 339 3817860</a><small>{contactEmail}</small></div><small>Locked in Basic Free. Availability also depends on verified router/gateway support.</small></section>}
export default function App(){
 const [active,setActive]=useState('Overview');const [theme,setTheme]=useState<'dark'|'light'>(()=>localStorage.getItem('routerguard-theme')==='light'?'light':'dark');const [profiles,setProfiles]=useState<LocalRouterProfile[]>(readSavedProfiles);const [selectedProfileId,setSelectedProfileId]=useState(()=>readSavedProfiles()[0]?.id||'');const [router,setRouter]=useState<RouterIdentity>(()=>{const p=readSavedProfiles()[0];return p?{manufacturer:p.manufacturer,model:p.model,firmware:p.firmware,confidence:'unknown'}:seed});const [gateway,setGateway]=useState(()=>readSavedProfiles()[0]?.gateway||'192.168.100.1');const [modal,setModal]=useState(false);
 const caps=useMemo(()=>assessCapabilities(router),[router]);
 return <div className={'app '+(theme==='light'?'light':'dark')}>
  <aside className="side">
   <div className="brand"><img className="brand-image" src="/routerguard-logo.webp" alt="RouterGuard secure network logo"/><div><b>RouterGuard</b><small>NETWORK SECURITY</small></div></div>
   <div className="workspace"><i/> Current network <ChevronDown size={14}/></div>
   <label className="navlabel">WORKSPACE</label>
   <nav>{nav.map(([name,Icon])=><button key={name} onClick={()=>setActive(name)} className={active===name?'nav active':'nav'}><Icon size={17}/>{name}{(name==='DNS insights')&&<LockKeyhole className="nav-lock" size={12}/>}</button>)}</nav>
   <div className="sidefoot"><div className="privacy"><LockKeyhole/><b>Local-first privacy</b><p>Network history and captures stay on your device. Cloud sync is off.</p><span><Check size={13}/> Privacy mode on</span></div><p className="agent"><i/> Local router access only</p><small>ROUTERGUARD 0.1.0 · FOUNDATION</small></div>
  </aside>
  <main>
   <header><span>Workspace <em>/</em> {active}</span><div className="topright"><b><HardDrive size={13}/> CURRENT NETWORK</b><button className="theme-toggle" type="button" onClick={()=>setTheme(current=>{const next=current==='dark'?'light':'dark';localStorage.setItem('routerguard-theme',next);return next;})} aria-label={theme==='dark'?'Switch to light mode':'Switch to dark mode'}>{theme==='dark'?<Sun size={16}/>:<Moon size={16}/>}<span>{theme==='dark'?'Light mode':'Dark mode'}</span></button><CircleHelp size={18}/><i>RG</i></div></header>
   <div className="content">
    <div className="heading"><div><label>NETWORK COMMAND CENTER</label><h1>{active==='Overview'?'Network overview':active}</h1><p>Monitor your network with transparent, privacy-first insights.</p></div><button className="outline" onClick={()=>{setRouter(seed);setGateway('192.168.100.1');setSelectedProfileId('');setModal(true)}}><Router size={16}/> Add router</button></div>
    <div className="warning"><AlertTriangle/><div><b>No verified router connection</b><p>RouterGuard will not show sample devices or invented traffic. Add a router profile and open its local management page to begin compatibility setup.</p></div><button onClick={()=>setModal(true)}>Add router</button></div>
    {active==='Plans & access'?<PlanCenter/>:
     active==='Settings'?<><DefaultSettings/><AccountSecurity/></>:
     active==='About'?<AboutPage/>:
     active==='Contact Us'?<ContactPage/>:
          active==='DNS insights'?<LockedPage title="DNS & website controls" tier="Advanced" description="Domain visibility and blocking require a supported DNS resolver or gateway policy integration." features={['Domain policy and allow/block lists','Per-device DNS policy','DNS security alerts and reports']}/>:
     active==='Security'?<LockedPage title="Advanced security operations" tier="Pro" description="Basic security notices are part of Free. Advanced inspection and prevention tools are available in Pro where supported." features={['Packet capture and protocol analysis','IDS/IPS integrations','Advanced firewall policies and owner-approved response']}/>:
     <div>
      <div className="stats">
       <div className="stat"><div>ROUTER PROFILE<Router size={17}/></div><strong>{router.model||'Not configured'}</strong><small>{router.manufacturer||'Add your local router'}</small></div>
       <div className="stat"><div>CONNECTED DEVICES<Network size={17}/></div><strong>—</strong><small>Waiting for verified local integration</small></div>
       <div className="stat"><div>ACTIVE THREATS<Shield size={17}/></div><strong>—</strong><small>Threat scanning not running</small></div>
       <div className="stat"><div>NETWORK HEALTH<Signal size={17}/></div><strong>Not measured</strong><small>Live telemetry unavailable</small></div>
      </div>
      <div className="columns">
       <section className="panel"><div className="paneltitle"><div><h2>Router connection</h2><p>Detected identity and firmware context</p></div><Pill state="unknown"/></div><div className="routerinfo"><div className="routericon"><Wifi/></div><div><h3>{router.manufacturer||'Router not configured'} {router.model}</h3><p>Firmware: {router.firmware||'Not provided'}</p><small>Profile details are user-supplied; live access is not yet verified.</small></div></div><div className="panelbottom"><span><LockKeyhole size={14}/> Read-only by default</span><button onClick={()=>setModal(true)}>Connection settings <ArrowUpRight size={14}/></button><button onClick={()=>{if(isPrivateGateway(gateway))window.open('http://'+gateway,'_blank','noopener,noreferrer')}} disabled={!isPrivateGateway(gateway)}>Open local router page <ArrowUpRight size={14}/></button></div></section>
       <section className="panel"><div className="paneltitle"><div><h2>Compatibility readiness</h2><p>Feature support for this router profile</p></div><Cpu/></div><div className="ready"><strong>{caps.filter(c=>c.state==='available').length}</strong><span>of {caps.length} verified available</span></div><div className="bar"><i/></div><p className="legend">Setup needed: {caps.filter(c=>c.state==='requires_setup').length} · Not verified/unsupported: {caps.filter(c=>c.state==='unknown'||c.state==='unsupported').length}</p><button className="link" onClick={()=>setActive('Router compatibility')}>View capability report →</button></section>
      </div>
      {active==='Router compatibility'?<section className="panel capability"><h2>Feature compatibility matrix</h2><p>Support is assessed per model and firmware; unknown never means supported.</p>{caps.map(c=><div className="caprow" key={c.id}><div><b>{c.label}</b><p>{c.reason}</p></div><Pill state={c.state}/></div>)}</section>:
       <section className="panel devices"><div className="paneltitle"><div><h2>{active==='Live traffic'?'Live traffic':'Devices on your network'}</h2><p>Live inventory and traffic will appear only after a verified router integration is available.</p></div></div><div className="empty-router-data"><Network size={24}/><b>No verified device data</b><span>Sample device rows have been removed. Connect a supported router integration to populate this section.</span></div><footer>No demo values · No remote router access</footer></section>}
      {active==='Overview'&&<><div className="panel"><div className="paneltitle"><div><h2>Local router setup</h2><p>Manage a profile for the router connected to this network.</p></div></div><p className="agent-instructions">The router's management page can be opened in a separate tab. Browser security and router firmware determine whether direct monitoring or configuration is supported. Opening the page does not mean RouterGuard is connected.</p><button className="outline" onClick={()=>setModal(true)}>Configure local router</button><p className="agent-disclaimer">No Windows agent, localhost service, pairing code or cloud relay is used.</p></div><RouterProfileVault profileId={selectedProfileId}/></>}
     </div>}
    <div className="bottomnote">RouterGuard does not bypass ISP restrictions or inspect encrypted HTTPS content. <span>Privacy by design.</span></div>
   </div>
  </main>
  {modal&&<div className="overlay" onClick={()=>setModal(false)}><section className="dialog" onClick={e=>e.stopPropagation()}><div className="dialoghead"><div><label>ROUTER PROFILE</label><h2>Configure router identity</h2></div><button onClick={()=>setModal(false)}><X/></button></div><p>Each router has its own browser-local profile. Selecting or adding a profile never changes another router or the global defaults.</p><label className="field">SAVED ROUTER PROFILES<select value={selectedProfileId} onChange={e=>{const id=e.target.value;setSelectedProfileId(id);const p=profiles.find(x=>x.id===id);if(p){setGateway(p.gateway);setRouter({manufacturer:p.manufacturer,model:p.model,firmware:p.firmware,confidence:'unknown'})}else{setGateway('192.168.100.1');setRouter(seed)}}}><option value="">New router profile</option>{profiles.map(p=><option key={p.id} value={p.id}>{p.manufacturer} {p.model} · {p.gateway}</option>)}</select></label>{(['manufacturer','model','firmware'] as const).map(k=><label className="field" key={k}>{k.toUpperCase()}<input value={router[k]??''} onChange={e=>setRouter({...router,[k]:e.target.value,confidence:'unknown'})}/></label>)}<label className="field">LOCAL GATEWAY ADDRESS<input placeholder="e.g. 192.168.100.1" value={gateway} onChange={e=>setGateway(e.target.value.trim())}/></label><div className="safe"><LockKeyhole/> Do not enter router passwords here. Browser-local profile only; router login remains on the router's own page.</div><button className="save" onClick={()=>{const id=selectedProfileId||crypto.randomUUID();const next:LocalRouterProfile={id,gateway,manufacturer:router.manufacturer,model:router.model,firmware:router.firmware??''};const updated=[...profiles.filter(p=>p.id!==id&&p.gateway!==gateway),next];localStorage.setItem('routerguard-router-profiles',JSON.stringify(updated));setProfiles(updated);setSelectedProfileId(id);setModal(false)}} disabled={!isPrivateGateway(gateway)}>Save router profile</button></section></div>}
 </div>
}
