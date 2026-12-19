import {useEffect,useState} from 'react';
import AdminPanel from './AdminPanel';
import {Eye,EyeOff,Sun,Moon,ShieldCheck,LockKeyhole} from 'lucide-react';

import {getApiBase} from './apiBase';
const API_BASE=getApiBase();
type Phase='checking'|'login'|'mfa'|'dashboard';

async function api(path:string,body?:Record<string,unknown>) {
  if(!API_BASE) throw new Error('This preview needs an explicitly configured account API.');
  const response=await fetch(`${API_BASE}${path}`,{
    method:body?'POST':'GET',
    credentials:'include',
    headers:body?{'content-type':'application/json'}:undefined,
    body:body?JSON.stringify(body):undefined
  });
  const data=await response.json().catch(()=>({error:'Unexpected server response'}));
  if(!response.ok) throw new Error(data.error || data.message || `Request failed (${response.status})`);
  return data;
}
function unwrap(value:Record<string,unknown>):Record<string,unknown>{
  return value.data&&typeof value.data==='object'?value.data as Record<string,unknown>:value;
}

export default function AdminPortal(){
  const [theme,setTheme]=useState<'dark'|'light'>(()=>localStorage.getItem('routerguard-admin-theme')==='light'?'light':'dark');
  const toggleTheme=()=>setTheme(current=>{const next=current==='dark'?'light':'dark';localStorage.setItem('routerguard-admin-theme',next);return next;});
  const [phase,setPhase]=useState<Phase>('login');
  const [email,setEmail]=useState('');
  const [password,setPassword]=useState('');
  const [showPassword,setShowPassword]=useState(false);
  const [code,setCode]=useState('');
  const [backupMode,setBackupMode]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');

  async function checkAdmin(){
    if(!API_BASE){setPhase('login');setNotice('This preview is isolated. Configure its API URL before testing account access.');return;}
    try { await api('/api/admin/status'); setPhase('dashboard'); setNotice(''); }
    catch{ setPhase('login'); setNotice('Sign in with an authorized administrator account.'); }
  }
  // Require fresh credentials and MFA on every new admin-page visit; do not auto-unlock from a persisted session.

  async function signIn(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();setBusy(true);setError('');
    try{
      const result=unwrap(await api('/api/auth/sign-in/email',{email,password}));
      setPassword('');
      if(result.twoFactorRedirect){setPhase('mfa');setCode('');setBackupMode(false);setNotice('Enter the current authenticator code. You can also use a one-time recovery code.');}
      else {await checkAdmin();}
    }catch(e){setError(e instanceof Error&&e.message.length<=220?e.message:'We could not sign you in. Check your details and try again.');}
    finally{setBusy(false);}
  }
  async function verifyMfa(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();setBusy(true);setError('');
    try{
      await api(backupMode?'/api/auth/two-factor/verify-backup-code':'/api/auth/two-factor/verify-totp',backupMode?{code}:{code,trustDevice:false});
      setCode('');setBackupMode(false);
      await checkAdmin();
    }catch(e){setError(e instanceof Error&&e.message.length<=220?e.message:'The verification code was not accepted. Please try again.');}
    finally{setBusy(false);}
  }
  async function signOut(){
    setBusy(true);setError('');
    try{
      await api('/api/auth/sign-out',{});
      setPhase('login');setPassword('');setCode('');setBackupMode(false);setNotice('You have been signed out.');
    }catch(e){setError(e instanceof Error&&e.message.length<=220?e.message:'Sign-out could not be confirmed. Check your connection and retry.');}
    finally{setBusy(false);}
  }

  if(phase==='dashboard') return <div className={"admin-portal-shell "+(theme==='light'?"light":"dark")}>
    <header className="admin-portal-header">
      <div className="portal-brand"><img src="/routerguard-logo.webp" alt="RouterGuard logo"/><div><strong>RouterGuard</strong><span>ADMINISTRATION</span></div></div>
      <div className="admin-header-actions"><span className="admin-secure-tag">SERVER VERIFIED · MFA</span><button className="admin-theme-toggle" type="button" onClick={toggleTheme}>{theme==='dark'?<Sun size={15}/>:<Moon size={15}/>}<span>{theme==='dark'?"Light mode":"Dark mode"}</span></button><button type="button" onClick={signOut}>Sign out</button></div>
    </header>
    <main className="admin-portal-main">
      <div className="admin-portal-title"><div><label>RESTRICTED CONTROL CENTER</label><h1>Administration</h1><p>Manage RouterGuard access and security from one clear workspace.</p></div></div>
      <AdminPanel/>
      <div className="admin-portal-assurance"><ShieldCheck size={15}/> Privileged actions require server-verified administrator access and MFA.</div>
    </main>
  </div>;

  return <main className={"admin-login-screen "+(theme==='light'?"admin-light":"admin-dark")}>
    <div className="admin-login-grid" aria-hidden="true"/>
    <section className="admin-login-layout">
      <aside className="admin-login-story">
        <div className="admin-login-brand-row">
          <div className="portal-brand"><img src="/routerguard-logo.webp" alt="RouterGuard logo"/><div><strong>RouterGuard</strong><span>ADMINISTRATION</span></div></div>
          <button className="admin-theme-toggle" type="button" onClick={toggleTheme}>{theme==='dark'?<Sun size={15}/>:<Moon size={15}/>}<span>{theme==='dark'?"Light mode":"Dark mode"}</span></button>
        </div>
        <div className="admin-login-story-copy">
          <div className="portal-eyebrow"><span/> PRIVATE CONTROL CENTER</div>
          <h1>Security starts with <em>verified access.</em></h1>
          <p>Manage RouterGuard access and activation securely from a dedicated administrator workspace.</p>
          <div className="admin-login-points">
            <div><ShieldCheck size={17}/><span><b>Protected administration</b><small>Privileged access is checked by the server.</small></span></div>
            <div><LockKeyhole size={17}/><span><b>Authenticator verification</b><small>A second step protects administrator sign-in.</small></span></div>
          </div>
        </div>
        <div className="admin-login-story-foot"><span><i/> PRIVATE BY DESIGN</span><span>RouterGuard Security</span></div>
      </aside>
      <section className="admin-login-panel">
        <div className="admin-login-panel-head"><span>RESTRICTED ADMIN ACCESS</span><small>SECURE SIGN IN</small></div>
        <h2>{phase==='mfa'?'Verify your identity':'Welcome back.'}</h2>
        <p>{phase==='mfa'?'Complete your authenticator check to enter the administration workspace.':'Sign in with your authorized administrator account to continue.'}</p>
        {phase==='checking'?<div className="admin-checking"><span className="admin-loading-dot"/>Checking secure administrator session…</div>:phase==='mfa'?
          <form onSubmit={verifyMfa} className="portal-form"><label>{backupMode?'One-time recovery code':'Authenticator code'}<input value={code} onChange={e=>setCode(backupMode?e.target.value.slice(0,32):e.target.value.replace(/\D/g,'').slice(0,6))} inputMode={backupMode?'text':'numeric'} autoComplete="one-time-code" placeholder={backupMode?'Enter recovery code':'6-digit code'} required minLength={backupMode?8:6} maxLength={backupMode?32:6}/></label><button className="portal-primary" disabled={busy||(backupMode?code.length<8:code.length!==6)}>{busy?'Verifying…':'Verify and continue'}</button><button type="button" className="portal-text-button" onClick={()=>{setBackupMode(v=>!v);setCode('');setError('');}}>{backupMode?'Use authenticator code':'Use a recovery code instead'}</button><button type="button" className="portal-text-button" onClick={()=>{setPhase('login');setCode('');setBackupMode(false);setError('');}}>Back to sign in</button></form>:
          <form onSubmit={signIn} className="portal-form"><label>Admin email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="username" required/></label><label>Password<div className="password-input-wrap"><input type={showPassword?'text':'password'} value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password" required/><button type="button" className="password-visibility" onClick={()=>setShowPassword(v=>!v)} aria-label={showPassword?'Hide password':'Show password'}>{showPassword?<EyeOff size={16}/>:<Eye size={16}/>}</button></div></label><button className="portal-primary" disabled={busy}>{busy?'Signing in…':'Continue securely'}</button></form>}
        {error&&<div className="portal-error" role="alert">{error}</div>}
        {notice&&phase!=='checking'&&<div className="portal-notice">{notice}</div>}
        <div className="admin-login-assurance"><LockKeyhole size={15}/><span>Protected account access · MFA verification required</span></div>
      </section>
    </section>
  </main>;
}
