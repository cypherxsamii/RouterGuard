import {useMemo,useState} from 'react';
import {Activity,AlertTriangle,ArrowUpRight,Check,ChevronDown,CircleHelp,Cpu,Globe,HardDrive,Info,LayoutDashboard,LockKeyhole,Network,Router,Search,Settings,Shield,ShieldCheck,Signal,Wifi,X,Sun,Moon} from 'lucide-react';
import {assessCapabilities} from './adapters/registry';
import AgentPanel from './AgentPanel';
import PlanCenter from './PlanCenter';
import DefaultSettings from './DefaultSettings';
import AccountSecurity from './AccountSecurity';
import AboutPage from './AboutPage';
import ContactPage from './ContactPage';
import type {RouterIdentity,Capability} from './types';

const seed:RouterIdentity={manufacturer:'Huawei',model:'HG8546M',firmware:'AC7.A / V3R017C10S102',confidence:'probable'};
const nav=[['Overview',LayoutDashboard],['Devices',Network],['Live traffic',Activity],['DNS insights',Globe],['Security',Shield],['Router compatibility',Router],['Plans & access',LockKeyhole],['Settings',Settings],['About',Info],['Contact Us',CircleHelp]] as const;
const demo=[['ThinkPad T450','192.168.1.104','A4:5E:60:••:••:21','This device'],['Android device','192.168.1.108','8C:••:••:••:4B:92','Mobile'],['Smart TV','192.168.1.112','34:••:••:••:91:07','Media']];
const contactEmail='routerguard.official@gmail.com';
const contactPhone='+923393817860';
const contactHref=`mailto:${contactEmail}?subject=${encodeURIComponent('RouterGuard support inquiry')}`;
function Pill({state}:{state:Capability['state']}){return <span className={'pill '+state}>{({available:'Available',requires_setup:'Setup needed',unsupported:'Unsupported',unknown:'Not verified'} as const)[state]}</span>}
function LockedPage({title,tier,description,features}:{title:string;tier:string;description:string;features:string[]}){return <section className="panel locked-feature-page"><div className="locked-feature-icon"><LockKeyhole size={22}/></div><span className="eyebrow">{tier.toUpperCase()} PLAN FEATURE</span><h2>{title}</h2><p>{description}</p><ul>{features.map(x=><li key={x}>{x}</li>)}</ul><div className="plan-contact-actions"><a className="contact-plan" href={contactHref}>Email support <span>↗</span></a><a className="contact-plan secondary-contact" href={`tel:${contactPhone}`}>Call +92 339 3817860</a><small>{contactEmail}</small></div><small>Locked in Basic Free. Availability also depends on verified router/gateway support.</small></section>}
export default function App(){
 const [active,setActive]=useState('Overview');const [theme,setTheme]=useState<'dark'|'light'>(()=>localStorage.getItem('routerguard-theme')==='light'?'light':'dark');const [router,setRouter]=useState(seed);const [query,setQuery]=useState('');const [modal,setModal]=useState(false);
 const caps=useMemo(()=>assessCapabilities(router),[router]);const rows=demo.filter(d=>(d[0]+d[1]).toLowerCase().includes(query.toLowerCase()));
 return <div className={'app '+(theme==='light'?'light':'dark')}>
  <aside className="side">
   <div className="brand"><img className="brand-image" src="/routerguard-logo.webp" alt="RouterGuard secure network logo"/><div><b>RouterGuard</b><small>NETWORK SECURITY</small></div></div>
   <div className="workspace"><i/> Local workspace <ChevronDown size={14}/></div>
   <label className="navlabel">WORKSPACE</label>
   <nav>{nav.map(([name,Icon])=><button key={name} onClick={()=>setActive(name)} className={active===name?'nav active':'nav'}><Icon size={17}/>{name}{(name==='DNS insights')&&<LockKeyhole className="nav-lock" size={12}/>}</button>)}</nav>
   <div className="sidefoot"><div className="privacy"><LockKeyhole/><b>Local-first privacy</b><p>Network history and captures stay on your device. Cloud sync is off.</p><span><Check size={13}/> Privacy mode on</span></div><p className="agent"><i/> Agent not connected</p><small>ROUTERGUARD 0.1.0 · FOUNDATION</small></div>
  </aside>
  <main>
   <header><span>Workspace <em>/</em> {active}</span><div className="topright"><b><HardDrive size={13}/> LOCAL MODE</b><button className="theme-toggle" type="button" onClick={()=>setTheme(current=>{const next=current==='dark'?'light':'dark';localStorage.setItem('routerguard-theme',next);return next;})} aria-label={theme==='dark'?'Switch to light mode':'Switch to dark mode'}>{theme==='dark'?<Sun size={16}/>:<Moon size={16}/>}<span>{theme==='dark'?'Light mode':'Dark mode'}</span></button><CircleHelp size={18}/><i>RG</i></div></header>
   <div className="content">
    <div className="heading"><div><label>NETWORK COMMAND CENTER</label><h1>{active==='Overview'?'Network overview':active}</h1><p>Monitor your network with transparent, privacy-first insights.</p></div><button className="outline" onClick={()=>setModal(true)}><Router size={16}/> Configure router</button></div>
    <div className="warning"><AlertTriangle/><div><b>Demo workspace — no live router connection</b><p>Device rows and activity are illustrative. RouterGuard has not logged into or changed your router.</p></div><button onClick={()=>setModal(true)}>Review setup</button></div>
    {active==='Plans & access'?<PlanCenter/>:
     active==='Settings'?<><DefaultSettings/><AccountSecurity/></>:
     active==='About'?<AboutPage/>:
     active==='Contact Us'?<ContactPage/>:
          active==='DNS insights'?<LockedPage title="DNS & website controls" tier="Advanced" description="Domain visibility and blocking require a supported DNS resolver or gateway policy integration." features={['Domain policy and allow/block lists','Per-device DNS policy','DNS security alerts and reports']}/>:
     active==='Security'?<LockedPage title="Advanced security operations" tier="Pro" description="Basic security notices are part of Free. Advanced inspection and prevention tools are available in Pro where supported." features={['Packet capture and protocol analysis','IDS/IPS integrations','Advanced firewall policies and owner-approved response']}/>:
     <div>
      <div className="stats">
       <div className="stat"><div>ROUTER DETECTED<Router size={17}/></div><strong>{router.manufacturer}</strong><small>{router.model} · probable match</small></div>
       <div className="stat"><div>CONNECTED DEVICES<Network size={17}/></div><strong>—</strong><small>Waiting for verified local integration</small></div>
       <div className="stat"><div>ACTIVE THREATS<Shield size={17}/></div><strong>—</strong><small>Threat scanning not running</small></div>
       <div className="stat"><div>NETWORK HEALTH<Signal size={17}/></div><strong>Not measured</strong><small>Live telemetry unavailable</small></div>
      </div>
      <div className="columns">
       <section className="panel"><div className="paneltitle"><div><h2>Router connection</h2><p>Detected identity and firmware context</p></div><Pill state="unknown"/></div><div className="routerinfo"><div className="routericon"><Wifi/></div><div><h3>{router.manufacturer} {router.model}</h3><p>Firmware: {router.firmware}</p><small>Identity confidence: probable · manually supplied</small></div></div><div className="panelbottom"><span><LockKeyhole size={14}/> Read-only by default</span><button onClick={()=>setModal(true)}>Connection settings <ArrowUpRight size={14}/></button></div></section>
       <section className="panel"><div className="paneltitle"><div><h2>Compatibility readiness</h2><p>Feature support for this router profile</p></div><Cpu/></div><div className="ready"><strong>{caps.filter(c=>c.state==='available').length}</strong><span>of {caps.length} verified available</span></div><div className="bar"><i/></div><p className="legend">Setup needed: {caps.filter(c=>c.state==='requires_setup').length} · Not verified/unsupported: {caps.filter(c=>c.state==='unknown'||c.state==='unsupported').length}</p><button className="link" onClick={()=>setActive('Router compatibility')}>View capability report →</button></section>
      </div>
      {active==='Router compatibility'?<section className="panel capability"><h2>Feature compatibility matrix</h2><p>Support is assessed per model and firmware; unknown never means supported.</p>{caps.map(c=><div className="caprow" key={c.id}><div><b>{c.label}</b><p>{c.reason}</p></div><Pill state={c.state}/></div>)}</section>:
       <section className="panel devices"><div className="paneltitle"><div><h2>{active==='Live traffic'?'Basic traffic overview':'Devices on your network'}</h2><p>{active==='Live traffic'?'Basic usage counters appear when a supported integration is connected.':'Inventory appears after a verified network integration.'}</p></div><div className="search"><Search size={15}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search devices"/></div></div><div className="thead"><span>DEVICE</span><span>IP ADDRESS</span><span>MAC ADDRESS</span><span>STATUS</span></div>{rows.map(d=><div className="devrow" key={d[1]}><b><Cpu size={16}/>{d[0]}<small>{d[3]}</small></b><span>{d[1]}</span><code>{d[2]}</code><span className="demo">Demo data</span></div>)}<footer>Illustrative rows only · Live discovery and usage require a verified integration</footer></section>}
      {active==='Overview'&&<AgentPanel/>}
     </div>}
    <div className="bottomnote">RouterGuard does not bypass ISP restrictions or inspect encrypted HTTPS content. <span>Privacy by design.</span></div>
   </div>
  </main>
  {modal&&<div className="overlay" onClick={()=>setModal(false)}><section className="dialog" onClick={e=>e.stopPropagation()}><div className="dialoghead"><div><label>ROUTER PROFILE</label><h2>Configure router identity</h2></div><button onClick={()=>setModal(false)}><X/></button></div><p>Enter identity verified from your router label or status page. This does not connect to or modify your router.</p>{(['manufacturer','model','firmware'] as const).map(k=><label className="field" key={k}>{k.toUpperCase()}<input value={router[k]??''} onChange={e=>setRouter({...router,[k]:e.target.value,confidence:'probable'})}/></label>)}<div className="safe"><LockKeyhole/> Do not enter your router password here. Credentials will be handled only through a verified, secure integration.</div><button className="save" onClick={()=>setModal(false)}>Save local profile</button></section></div>}
 </div>
}
