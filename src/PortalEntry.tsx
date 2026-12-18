import {useEffect,useState} from 'react';
import {ArrowRight,ShieldCheck,LockKeyhole,Globe2} from 'lucide-react';
import App from './App';
import AdminPortal from './AdminPortal';
import AccountSecurity from './AccountSecurity';

type PortalMode='welcome'|'guest';
function Brand(){return <div className="portal-brand"><img src="/routerguard-logo.webp" alt="RouterGuard logo"/><div><strong>RouterGuard</strong><span>SMART NETWORK SECURITY</span></div></div>;}

function UserPortalWelcome({navigate}:{navigate:(path:string)=>void}){
 const [mode,setMode]=useState<PortalMode>('welcome');
 if(mode==='guest')return <><div className="guest-ribbon"><span>GUEST WORKSPACE</span><span>Local session · No account required</span><button onClick={()=>setMode('welcome')}>Exit guest mode</button></div><App/></>;
 return <main className="welcome-shell">
  <div className="welcome-grid" aria-hidden="true"/>
  <header className="welcome-header"><Brand/><span className="welcome-status"><i/> PRIVATE BY DESIGN</span></header>
  <section className="welcome-hero">
   <div className="welcome-copy">
    <div className="welcome-kicker"><span/> NETWORK VISIBILITY. BUILT AROUND YOU.</div>
    <h1>See your network.<br/><em>Secure your space.</em></h1>
    <p>Understand what is connected, monitor supported network signals, and manage your security from one clear workspace.</p>
    <div className="welcome-actions">
     <button className="welcome-primary" onClick={()=>navigate('/login')}>Login <ArrowRight size={17}/></button>
     <button className="welcome-secondary" onClick={()=>navigate('/signup')}>Create account</button>
    </div>
    <button className="welcome-guest" onClick={()=>setMode('guest')}>Explore in guest mode <ArrowRight size={14}/></button>
   </div>
   <div className="welcome-visual" aria-hidden="true"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="welcome-core"><img src="/routerguard-logo.webp" alt=""/><span>ROUTERGUARD</span><small>NETWORK SECURITY</small></div><div className="visual-chip chip-top"><ShieldCheck size={17}/><span>Privacy-first</span></div><div className="visual-chip chip-bottom"><LockKeyhole size={16}/><span>Secure workspace</span></div><div className="visual-node node-one"/><div className="visual-node node-two"/><div className="visual-node node-three"/></div>
  </section>
  <footer className="welcome-footer"><span><ShieldCheck size={14}/> Read-only by default</span><span><Globe2 size={14}/> Local-first privacy</span><span>RouterGuard · Network clarity, without compromise</span></footer>
 </main>;
}

export default function PortalEntry(){
 const buildPortal=(import.meta.env.VITE_PORTAL||'').toLowerCase();
 const host=typeof window!=='undefined'?window.location.hostname.toLowerCase():'';
 const isAdminPortal=buildPortal==='admin'||host==='router-guard-admin.pages.dev'||host.endsWith('.router-guard-admin.pages.dev');
 const [path,setPath]=useState(()=>typeof window!=='undefined'?window.location.pathname.toLowerCase():'/');

 useEffect(()=>{const onPopState=()=>setPath(window.location.pathname.toLowerCase());window.addEventListener('popstate',onPopState);return ()=>window.removeEventListener('popstate',onPopState);},[]);
 function navigate(nextPath:string){const normalized=nextPath==='/'?'/':nextPath.toLowerCase();if(window.location.pathname!==normalized)window.history.pushState({},'',normalized);setPath(normalized);window.scrollTo({top:0,behavior:'smooth'});}
 if(isAdminPortal)return <AdminPortal/>;
 if(path==='/login'||path==='/signup'){
  const signup=path==='/signup';
  return <main className="auth-shell"><div className="auth-backdrop"/><section className="auth-layout"><div className="auth-aside"><Brand/><div><span className="welcome-kicker">ROUTERGUARD ACCOUNT</span><h1>{signup?'Create your secure workspace.':'Welcome back to your network.'}</h1><p>{signup?'One account for your RouterGuard workspace. Verify your email to get started.':'Sign in to continue to your RouterGuard workspace.'}</p></div><div className="auth-assurance"><ShieldCheck size={18}/><span>Private by design. Your router credentials stay local.</span></div></div><div className="auth-form-panel"><button className="auth-home-link" onClick={()=>navigate('/')}>← Home</button><div className="auth-form-heading"><span>{signup?'GET STARTED':'ACCOUNT ACCESS'}</span><h2>{signup?'Create account':'Login'}</h2><p>{signup?'Enter your details to begin registration.':'Enter your account details to continue.'}</p></div><AccountSecurity key={path} routeMode={signup?'signup':'login'} onNavigate={navigate}/><div className="auth-switch">{signup?'Already have an account?':'New to RouterGuard?'} <button onClick={()=>navigate(signup?'/login':'/signup')}>{signup?'Login':'Create account'}</button></div></div></section></main>;
 }
 return <UserPortalWelcome navigate={navigate}/>;
}
