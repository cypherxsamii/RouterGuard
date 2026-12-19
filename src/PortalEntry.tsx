import {useEffect,useState} from 'react';
import {ArrowRight,ArrowUpRight,ShieldCheck,LockKeyhole,Globe2,Activity,Eye,Network,Mail,CheckCircle2,Sparkles} from 'lucide-react';
import App from './App';
import AdminPortal from './AdminPortal';
import AccountSecurity from './AccountSecurity';
import {getApiBase} from './apiBase';

const API_BASE=getApiBase();

async function lockPreviousSession():Promise<boolean>{
 if(!API_BASE)return true;
 try{const response=await fetch(API_BASE+'/api/auth/sign-out',{method:'POST',credentials:'include',headers:{'content-type':'application/json'},body:'{}',cache:'no-store'});return response.ok;}catch{return false;}
}

type PortalMode='welcome'|'guest';
function Brand(){return <div className="portal-brand"><img src="/routerguard-logo.webp" alt="RouterGuard logo"/><div><strong>RouterGuard</strong><span>SMART NETWORK SECURITY</span></div></div>;}

function UserPortalWelcome({navigate}:{navigate:(path:string)=>void}){
 const [mode,setMode]=useState<PortalMode>('welcome');
 useEffect(()=>{
  const items=Array.from(document.querySelectorAll<HTMLElement>('.welcome-reveal'));
  if(!('IntersectionObserver' in window)){items.forEach(item=>item.classList.add('is-visible'));return;}
  const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add('is-visible');observer.unobserve(entry.target);}}),{threshold:.12});
  items.forEach(item=>observer.observe(item));
  return ()=>observer.disconnect();
 },[]);
 if(mode==='guest')return <><div className="guest-ribbon"><span>GUEST WORKSPACE</span><span>Local session · No account required</span><button onClick={()=>setMode('welcome')}>Exit guest mode</button></div><App/></>;
 return <main className="welcome-shell">
  <div className="welcome-grid" aria-hidden="true"/>
  <div className="welcome-glow welcome-glow-one" aria-hidden="true"/>
  <div className="welcome-glow welcome-glow-two" aria-hidden="true"/>
  <header className="welcome-header">
   <Brand/>
   <nav className="welcome-nav" aria-label="Main navigation">
    <a href="#welcome-about">About Us</a><a href="#welcome-features">Features</a><a href="#welcome-pricing">Pricing</a><a href="#welcome-contact">Contact Us</a>
   </nav>
   <div className="welcome-header-actions"><button className="welcome-nav-login" onClick={()=>navigate('/signin')}>Login</button><button className="welcome-nav-signup" onClick={()=>navigate('/signup')}>Create Account <ArrowUpRight size={14}/></button></div>
   <span className="welcome-status"><i/> PRIVATE BY DESIGN</span>
  </header>
  <section className="welcome-hero">
   <div className="welcome-copy">
    <div className="welcome-kicker"><span/> NETWORK VISIBILITY. BUILT AROUND YOU.</div>
    <h1>See your network.<br/><em>Secure your space.</em></h1>
    <p>Understand what is connected, monitor supported network signals, and manage your security from one clear workspace.</p>
    <div className="welcome-actions">
     <button className="welcome-primary" onClick={()=>navigate('/signin')}>Login <ArrowRight size={17}/></button>
     <button className="welcome-secondary" onClick={()=>navigate('/signup')}>Create account</button>
    </div>
    <button className="welcome-guest" onClick={()=>setMode('guest')}>Explore in guest mode <ArrowRight size={14}/></button>
    <div className="welcome-trust-row"><span><CheckCircle2 size={14}/> Privacy-first approach</span><span><CheckCircle2 size={14}/> Transparent capabilities</span></div>
   </div>
   <div className="welcome-visual" aria-hidden="true"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="welcome-core"><img src="/routerguard-logo.webp" alt=""/><span>ROUTERGUARD</span><small>NETWORK SECURITY</small></div><div className="visual-chip chip-top"><ShieldCheck size={17}/><span>Privacy-first</span></div><div className="visual-chip chip-bottom"><LockKeyhole size={16}/><span>Secure workspace</span></div><div className="visual-node node-one"/><div className="visual-node node-two"/><div className="visual-node node-three"/></div>
  </section>
  <section className="welcome-section welcome-about welcome-reveal" id="welcome-about">
   <div className="welcome-section-heading"><span className="welcome-section-kicker">ABOUT ROUTERGUARD</span><h2>Network clarity, <em>without compromise.</em></h2><p>RouterGuard is being built to make home and small-network visibility easier to understand, with security-conscious defaults and clear information about what your router actually supports.</p></div>
   <div className="welcome-about-grid"><div className="welcome-about-copy"><p>Networks are part of everyday life, but understanding what is connected and how a router behaves should not require specialist knowledge. RouterGuard brings useful network context into one straightforward workspace, helping people make informed decisions about their own network.</p><p>We believe trust starts with transparency. RouterGuard is designed around local-first principles, read-only defaults and honest capability reporting. Features depend on the router model, firmware and available integrations; unavailable capabilities are never presented as verified results.</p><div className="welcome-founder"><div className="welcome-founder-mark">SA</div><div><small>FOUNDER</small><strong>Salman Afzal</strong><span>Founder of RouterGuard</span></div></div></div><div className="welcome-about-highlight"><ShieldCheck size={25}/><strong>Security should be understandable.</strong><p>Our goal is to make network information clearer while keeping the network owner's control and privacy at the center of the experience.</p></div></div>
  </section>
  <section className="welcome-section welcome-features welcome-reveal" id="welcome-features">
   <div className="welcome-section-heading centered"><span className="welcome-section-kicker">WHAT WE ARE BUILDING</span><h2>One clear view of <em>your network.</em></h2><p>Practical tools designed to help you understand your network without overstating what has been verified.</p></div>
   <div className="welcome-feature-grid">
    <article className="welcome-feature-card"><div><Network size={21}/></div><h3>Device awareness</h3><p>Work toward a clearer view of devices on your network when a supported router integration is available.</p></article>
    <article className="welcome-feature-card"><div><Activity size={21}/></div><h3>Network insights</h3><p>Bring useful network health and activity context together in an understandable workspace.</p></article>
    <article className="welcome-feature-card"><div><LockKeyhole size={21}/></div><h3>Privacy-first design</h3><p>Local-first principles and read-only defaults help keep network owners in control.</p></article>
    <article className="welcome-feature-card"><div><Eye size={21}/></div><h3>Honest visibility</h3><p>See what is verified, what needs setup and what is not supported by your router.</p></article>
   </div>
  </section>
  <section className="welcome-section welcome-principles welcome-reveal">
   <div className="welcome-principle-panel"><div><span className="welcome-section-kicker">OUR PRINCIPLES</span><h2>Built around <em>your control.</em></h2><p>Network security tools should explain what they do, respect the owner's decisions and make limitations clear. RouterGuard aims to follow those principles as the product develops.</p></div><div className="welcome-principle-list"><span><CheckCircle2 size={17}/> Read-only by default</span><span><CheckCircle2 size={17}/> No invented device or traffic data</span><span><CheckCircle2 size={17}/> Router compatibility checked honestly</span><span><CheckCircle2 size={17}/> Privacy-conscious product direction</span></div></div>
  </section>
  <section className="welcome-section welcome-pricing welcome-reveal" id="welcome-pricing">
   <div className="welcome-section-heading centered"><span className="welcome-section-kicker">PLANS & ACCESS</span><h2>Clear access. <em>No surprises.</em></h2><p>Explore RouterGuard and review available plan information as the product and supported capabilities continue to develop.</p></div>
   <div className="welcome-pricing-card"><div className="welcome-pricing-icon"><Sparkles size={22}/></div><div><h3>Explore RouterGuard</h3><p>Start with the available workspace and see the current capabilities. Plan features and availability may depend on verified router support.</p></div><div className="welcome-pricing-actions"><button className="welcome-primary" onClick={()=>navigate('/signup')}>Create account <ArrowRight size={16}/></button><a href="#welcome-contact">Ask about plans <ArrowUpRight size={14}/></a></div></div>
   <p className="welcome-pricing-note">No unverified prices or feature guarantees are shown here. Contact us for current plan and availability information.</p>
  </section>
  <section className="welcome-section welcome-contact welcome-reveal" id="welcome-contact">
   <div className="welcome-contact-panel"><div><span className="welcome-section-kicker">GET IN TOUCH</span><h2>Questions about <em>RouterGuard?</em></h2><p>For product questions, feedback, support or business inquiries, our team can be reached by email. Please never send passwords, one-time codes or recovery credentials.</p></div><a className="welcome-contact-button" href="mailto:routerguard.official@gmail.com?subject=RouterGuard%20inquiry"><Mail size={17}/> routerguard.official@gmail.com <ArrowUpRight size={15}/></a></div>
  </section>
  <footer className="welcome-footer welcome-footer-expanded"><div className="welcome-footer-brand"><Brand/><p>Network clarity, without compromise.</p></div><div className="welcome-footer-links"><a href="#welcome-about">About Us</a><a href="#welcome-features">Features</a><a href="#welcome-pricing">Pricing</a><a href="#welcome-contact">Contact Us</a><button onClick={()=>navigate('/signin')}>Login</button><button onClick={()=>navigate('/signup')}>Create Account</button></div><div className="welcome-footer-bottom"><span><ShieldCheck size={14}/> Read-only by default</span><span><Globe2 size={14}/> Local-first privacy</span><span>© {new Date().getFullYear()} RouterGuard · Built by Salman Afzal</span></div></footer>
 </main>;
}

function AuthenticatedWorkspace({navigate}:{navigate:(path:string)=>void}){
 const [status,setStatus]=useState<'checking'|'authenticated'|'signed-out'|'unavailable'>('checking');
 useEffect(()=>{
  let active=true;
  if(!API_BASE){setStatus('unavailable');return()=>{active=false;};}
  void fetch(API_BASE+'/api/auth/get-session',{credentials:'include',cache:'no-store'})
   .then(async response=>{
    if(!response.ok)throw new Error('Account service unavailable');
    const result=await response.json() as {data?:{session?:unknown;user?:unknown};session?:unknown;user?:unknown};
    const payload=result.data&&typeof result.data==='object'?result.data:result;
    const session=payload.session&&typeof payload.session==='object'?payload.session as {user?:unknown}:payload;
    const user=payload.user??session.user;
    if(active)setStatus(user&&typeof user==='object'?'authenticated':'signed-out');
   })
   .catch(()=>{if(active)setStatus('unavailable');});
  return()=>{active=false;};
 },[]);
 if(status==='checking')return <main className="auth-shell"><section className="auth-form-panel"><p>Checking your RouterGuard account session…</p></section></main>;
 if(status==='signed-out'){return <main className="auth-shell"><section className="auth-form-panel"><p>Your session is not active.</p><button className="auth-home-link" onClick={()=>navigate('/signin')}>Sign in to continue</button></section></main>;}
 if(status==='unavailable')return <main className="auth-shell"><section className="auth-form-panel"><h2>Workspace unavailable</h2><p>We could not verify your account session. Please check the account service and try signing in again.</p><button className="auth-home-link" onClick={()=>navigate('/signin')}>Back to login</button></section></main>;
 return <App onSessionExpired={()=>navigate('/signin')}/>;
}

export default function PortalEntry(){
 const buildPortal=(import.meta.env.VITE_PORTAL||'').toLowerCase();
 const host=typeof window!=='undefined'?window.location.hostname.toLowerCase():'';
 const isAdminPortal=buildPortal==='admin'||host==='router-guard-admin.pages.dev'||host.endsWith('.router-guard-admin.pages.dev');
 const [path,setPath]=useState(()=>typeof window!=='undefined'?window.location.pathname.replace(/\/$/,'')||'/':'/');
 const [sessionLockReady,setSessionLockReady]=useState(false);
 const [sessionLockFailed,setSessionLockFailed]=useState(false);
 useEffect(()=>{let active=true;void lockPreviousSession().then(ok=>{if(active){setSessionLockFailed(!ok);setSessionLockReady(true);}});return()=>{active=false;};},[]);
 useEffect(()=>{const onPopState=()=>setPath(window.location.pathname.replace(/\/$/,'')||'/');window.addEventListener('popstate',onPopState);return ()=>window.removeEventListener('popstate',onPopState);},[]);
 function navigate(nextPath:string){const normalized=nextPath==='/'?'/':nextPath.toLowerCase().replace(/\/$/,'');window.history.pushState({},'',normalized);setPath(normalized);window.scrollTo({top:0,behavior:'smooth'});}
 if(!sessionLockReady)return <main className="auth-shell"><section className="auth-form-panel"><p>Securing your RouterGuard session…</p></section></main>;
 if(sessionLockFailed)return <main className="auth-shell"><section className="auth-form-panel"><h2>Session lock could not be confirmed</h2><p>For your security, RouterGuard will not open until the account service confirms the previous session is closed.</p><button className="auth-home-link" onClick={()=>window.location.reload()}>Try again</button></section></main>;
 if(isAdminPortal)return <AdminPortal/>;
 if(path==='/app')return <AuthenticatedWorkspace navigate={navigate}/>;
 if(path==='/demo')return <App/>;
 if(path!=='/'&&path!=='/signin'&&path!=='/signup')return <main className="auth-shell"><section className="auth-form-panel"><h2>404 · Page not found</h2><p>This RouterGuard page does not exist.</p><button className="auth-home-link" onClick={()=>navigate('/')}>Return to home</button></section></main>;
 if(path==='/signin'||path==='/signup'){
  const signup=path==='/signup';
  return <main className="auth-shell"><div className="auth-backdrop"/><section className="auth-layout"><div className="auth-aside"><Brand/><div><span className="welcome-kicker">ROUTERGUARD ACCOUNT</span><h1>{signup?'Create your secure workspace.':'Welcome back to your network.'}</h1><p>{signup?'One account for your RouterGuard workspace. Verify your email to get started.':'Sign in to continue to your RouterGuard workspace.'}</p></div><div className="auth-assurance"><ShieldCheck size={18}/><span>Private by design. Your router credentials stay local.</span></div></div><div className="auth-form-panel"><button className="auth-home-link" onClick={()=>navigate('/')}>← Home</button><div className="auth-form-heading"><span>{signup?'GET STARTED':'ACCOUNT ACCESS'}</span><h2>{signup?'Create account':'Login'}</h2><p>{signup?'Enter your details to begin registration.':'Enter your account details to continue.'}</p></div><AccountSecurity key={path} routeMode={signup?'signup':'login'} onNavigate={navigate} onAuthenticated={()=>navigate('/app')}/><div className="auth-switch">{signup?'Already have an account?':'New to RouterGuard?'} <button onClick={()=>navigate(signup?'/signin':'/signup')}>{signup?'Login':'Create account'}</button></div></div></section></main>;
 }
 return <UserPortalWelcome navigate={navigate}/>;
}
