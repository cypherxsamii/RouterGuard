import {useEffect,useState} from 'react';
import App from './App';
import AdminPortal from './AdminPortal';
import AccountSecurity from './AccountSecurity';

type PortalMode='welcome'|'guest';
function Brand(){return <div className="portal-brand"><img src="/routerguard-logo.webp" alt="RouterGuard logo"/><div><strong>RouterGuard</strong><span>SMART NETWORK SECURITY</span></div></div>;}

function UserPortalWelcome({navigate}:{navigate:(path:string)=>void}){
 const [mode,setMode]=useState<PortalMode>('welcome');
 if(mode==='guest')return <><div className="guest-ribbon"><span>GUEST MODE</span><span>Local workspace · No account required</span><button onClick={()=>setMode('welcome')}>Exit guest mode</button></div><App/></>;
 return <div className="portal-screen"><div className="portal-card">
  <Brand/><div className="portal-eyebrow">PRIVATE NETWORK WORKSPACE</div>
  <h1>Your network.<br/><span>Your visibility.</span></h1>
  <p>Explore RouterGuard in guest mode without creating an account. Guest mode does not create an account or sync account data. A few preferences may remain in this browser's local storage.</p>
  <button className="portal-primary" onClick={()=>setMode('guest')}>Continue as guest <span>→</span></button>
  <div className="portal-account"><strong>RouterGuard accounts</strong><p>Sign in to an existing account or create a new account. Email verification is required.</p>
   <div className="portal-auth-links"><a href="/login" onClick={e=>{e.preventDefault();navigate('/login')}}>Sign in</a><a href="/signup" onClick={e=>{e.preventDefault();navigate('/signup')}}>Create account</a></div>
  </div>
  <div className="portal-foot"><span><i/> Privacy-first by design</span><span>Basic · Free</span></div>
 </div></div>;
}

export default function PortalEntry(){
 const buildPortal=(import.meta.env.VITE_PORTAL||'').toLowerCase();
 const host=typeof window!=='undefined'?window.location.hostname.toLowerCase():'';
 const isAdminPortal=buildPortal==='admin'||host==='router-guard-admin.pages.dev'||host.endsWith('.router-guard-admin.pages.dev');
 const [path,setPath]=useState(()=>typeof window!=='undefined'?window.location.pathname.toLowerCase():'/');

 useEffect(()=>{
  const onPopState=()=>setPath(window.location.pathname.toLowerCase());
  window.addEventListener('popstate',onPopState);
  return ()=>window.removeEventListener('popstate',onPopState);
 },[]);
 function navigate(nextPath:string){
  const normalized=nextPath==='/'?'/':nextPath.toLowerCase();
  if(window.location.pathname!==normalized)window.history.pushState({},'',normalized);
  setPath(normalized);
  window.scrollTo({top:0,behavior:'auto'});
 }
 if(isAdminPortal)return <AdminPortal/>;
 if(path==='/login'||path==='/signup')return <div className="portal-screen"><div className="portal-card"><Brand/><div className="portal-eyebrow">SECURE ACCOUNT ACCESS</div><AccountSecurity routeMode={path==='/signup'?'signup':'login'} onNavigate={navigate}/><div className="portal-foot"><a href="/" onClick={e=>{e.preventDefault();navigate('/')}}>Back to home</a><span>Privacy-first by design</span></div></div></div>;
 if(path!=='/')navigate('/');
 return <UserPortalWelcome navigate={navigate}/>;
}
