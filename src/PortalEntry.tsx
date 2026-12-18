import {useState} from 'react';
import App from './App';
import AdminPortal from './AdminPortal';

type PortalMode = 'welcome' | 'guest';

function Brand() {
  return <div className="portal-brand"><img src="/routerguard-logo.webp" alt="RouterGuard logo"/><div><strong>RouterGuard</strong><span>SMART NETWORK SECURITY</span></div></div>;
}

function UserPortalWelcome() {
  const [mode,setMode]=useState<PortalMode>('welcome');
  if(mode==='guest') return <><div className="guest-ribbon"><span>GUEST MODE</span><span>Local workspace · No account required</span><button onClick={()=>setMode('welcome')}>Exit guest mode</button></div><App/></>;
  return <div className="portal-screen">
    <div className="portal-card">
      <Brand/>
      <div className="portal-eyebrow">PRIVATE NETWORK WORKSPACE</div>
      <h1>Your network.<br/><span>Your visibility.</span></h1>
      <p>Explore RouterGuard in guest mode without creating an account. Guest mode does not create an account or sync account data. A few preferences may remain in this browser's local storage.</p>
      <button className="portal-primary" onClick={()=>setMode('guest')}>Continue as guest <span>→</span></button>
      <div className="portal-account">
        <strong>RouterGuard accounts</strong>
        <p>Optional account sign-in and signup will be enabled after email verification and recovery are connected and tested.</p>
        <span className="portal-pending">ACCOUNT ACCESS NOT YET ENABLED</span>
      </div>
      <div className="portal-foot"><span><i/> Privacy-first by design</span><span>Basic · Free</span></div>
    </div>
  </div>;
}

export default function PortalEntry() {
  // Prefer the explicit build flag, but also detect the dedicated admin Pages hostname.
  // This keeps the admin portal isolated even if a Pages build omits project env vars.
  const buildPortal = (import.meta.env.VITE_PORTAL || '').toLowerCase();
  const host = typeof window !== 'undefined' ? window.location.hostname.toLowerCase() : '';
  const isAdminPortal = buildPortal === 'admin' || host === 'router-guard-admin.pages.dev' || host.endsWith('.router-guard-admin.pages.dev');
  return isAdminPortal ? <AdminPortal/> : <UserPortalWelcome/>;
}
