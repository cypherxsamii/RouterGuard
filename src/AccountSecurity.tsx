import {useEffect,useState,type FormEvent} from 'react';
import {Check,Copy,KeyRound,LockKeyhole,ShieldCheck,Smartphone} from 'lucide-react';

const API_BASE=(import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/,'');
type Phase='checking'|'signed-out'|'signed-in'|'challenge'|'enrollment';
type SessionUser={email?:string;name?:string;twoFactorEnabled?:boolean};
type ApiResult=Record<string,unknown>;

async function authRequest(path:string,body?:Record<string,unknown>):Promise<ApiResult>{
 const response=await fetch(`${API_BASE}/api/auth/${path}`,{
  method:body?'POST':'GET',credentials:'include',
  headers:body?{'content-type':'application/json'}:undefined,
  body:body?JSON.stringify(body):undefined
 });
 const data=await response.json().catch(()=>({message:'Unexpected response from account service.'})) as ApiResult;
 if(!response.ok) throw new Error(String(data.message||data.error||`Request failed (${response.status})`));
 return data;
}
function unwrap(value:ApiResult):ApiResult{return value.data&&typeof value.data==='object'?value.data as ApiResult:value;}
function getManualSecret(uri:string):string{
 try{return new URL(uri).searchParams.get('secret')||'';}catch{return '';}
}

export default function AccountSecurity(){
 const [phase,setPhase]=useState<Phase>('checking');
 const [user,setUser]=useState<SessionUser|null>(null);
 const [email,setEmail]=useState('');const [password,setPassword]=useState('');
 const [code,setCode]=useState('');const [secret,setSecret]=useState('');const [backupMode,setBackupMode]=useState(false);
 const [backupCodes,setBackupCodes]=useState<string[]>([]);
 const [notice,setNotice]=useState('Checking account session…');const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);const [copied,setCopied]=useState(false);

 async function refreshSession(){
  const result=await authRequest('get-session');
  const session=(result.session&&typeof result.session==='object'?result.session:result) as ApiResult;
  const account=session.user&&typeof session.user==='object'?session.user as SessionUser:null;
  if(account){setUser(account);setPhase('signed-in');setNotice('');}
  else{setUser(null);setPhase('signed-out');setNotice('Sign in to manage account security.');}
 }
 useEffect(()=>{if(!API_BASE){setPhase('signed-out');setNotice('Account API is not configured for this deployment.');return;}refreshSession().catch(e=>{setPhase('signed-out');setNotice(e instanceof Error?e.message:'Account service unavailable.');});},[]);

 async function signIn(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setError('');
  try{
   const result=unwrap(await authRequest('sign-in/email',{email,password,rememberMe:true}));
   setPassword('');
   if(result.twoFactorRedirect){setPhase('challenge');setNotice('Enter the code from your authenticator app or a one-time backup code.');}
   else await refreshSession();
  }catch(e){setError(e instanceof Error?e.message:'Sign in failed.');}
  finally{setBusy(false);}
 }
 async function verifyChallenge(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setError('');
  try{await authRequest(backupMode?'two-factor/verify-backup-code':'two-factor/verify-totp',backupMode?{code}:{code,trustDevice:false});setCode('');setBackupMode(false);await refreshSession();}
  catch(e){setError(e instanceof Error?e.message:'Verification failed.');}
  finally{setBusy(false);}
 }
 async function beginEnrollment(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setError('');setNotice('');
  try{
   const result=unwrap(await authRequest('two-factor/enable',{password,method:'totp',issuer:'RouterGuard'}));
   const uri=String(result.totpURI||'');const codes=Array.isArray(result.backupCodes)?result.backupCodes.map(String):[];
   const key=getManualSecret(uri);
   if(!key) throw new Error('The authenticator setup response did not include a valid TOTP secret.');
   setSecret(key);setBackupCodes(codes);setPassword('');setCode('');setPhase('enrollment');
  }catch(e){setError(e instanceof Error?e.message:'Could not start authenticator setup.');}
  finally{setBusy(false);}
 }
 async function confirmEnrollment(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setError('');
  try{
   await authRequest('two-factor/verify-totp',{code,trustDevice:false});
   setCode('');setSecret('');setBackupCodes([]);await refreshSession();setNotice('Authenticator enabled. Future password sign-ins will require a code.');
  }catch(e){setError(e instanceof Error?e.message:'Authenticator code was not accepted.');}
  finally{setBusy(false);}
 }
 async function disableAuthenticator(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setError('');
  try{
   await authRequest('two-factor/disable',{password});
   setPassword('');setBackupCodes([]);await refreshSession();setNotice('Authenticator protection has been disabled for this account.');
  }catch(e){setError(e instanceof Error?e.message:'Could not disable authenticator.');}
  finally{setBusy(false);}
 }
 async function signOut(){
  setBusy(true);try{await authRequest('sign-out',{});}catch{/* Session may already be expired. */}
  setUser(null);setPassword('');setCode('');setSecret('');setBackupCodes([]);setPhase('signed-out');setNotice('Signed out.');
  setBusy(false);
 }
 async function copyCodes(){
  try{await navigator.clipboard.writeText(backupCodes.join('\n'));setCopied(true);}catch{setError('Clipboard access was blocked. Copy the codes manually.');}
 }
 const enabled=Boolean(user?.twoFactorEnabled);
 return <section className="account-security panel">
  <div className="account-security-heading"><div><span className="eyebrow">ACCOUNT PROTECTION</span><h2>Account security</h2><p>Authenticator protection is optional for regular user accounts.</p></div><ShieldCheck size={23}/></div>
  {!API_BASE?<div className="account-security-note">Account service is not connected yet. This panel becomes active after the RouterGuard API is deployed and configured.</div>:null}
  {phase==='checking'?<p className="account-security-note">{notice}</p>:null}
  {phase==='signed-out'?<div className="account-security-content">
   <div className="account-security-note"><LockKeyhole size={16}/><span>Guest mode does not require an account. Sign in only if you already have a RouterGuard account. New account registration remains unavailable until verified email delivery is enabled.</span></div>
   <form className="account-security-form" onSubmit={signIn}>
    <label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="username" required/></label>
    <label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password" required/></label>
    <button className="account-security-primary" disabled={busy||!API_BASE}>{busy?'Please wait…':'Sign in to account'}</button>
   </form>
   {notice&&<p className="account-security-muted">{notice}</p>}
  </div>:null}
  {phase==='challenge'?<form className="account-security-form" onSubmit={verifyChallenge}>
   <p className="account-security-muted">Two-step verification is enabled on this account. Your account session will not be created until verification succeeds.</p>
   <label>{backupMode?'One-time backup code':'Authenticator code'}<input value={code} onChange={e=>setCode(backupMode?e.target.value.slice(0,32):e.target.value.replace(/\D/g,'').slice(0,6))} inputMode={backupMode?'text':'numeric'} autoComplete="one-time-code" placeholder={backupMode?'Enter a recovery code':'6-digit code'} minLength={backupMode?8:6} maxLength={backupMode?32:6} required/></label>
   <button className="account-security-primary" disabled={busy||(backupMode?code.length<8:code.length!==6)}>{busy?'Verifying…':'Verify code'}</button><button type="button" className="account-security-secondary" onClick={()=>{setBackupMode(v=>!v);setCode('');}}>{backupMode?'Use authenticator code':'Use a backup code instead'}</button>
  </form>:null}
  {phase==='signed-in'?<div className="account-security-content">
   <div className="account-security-user"><div><b>{user?.email||'Signed-in account'}</b><small>Authenticated RouterGuard account</small></div><button type="button" onClick={signOut} disabled={busy}>Sign out</button></div>
   <div className="account-factor-row"><div className="account-factor-icon"><Smartphone size={19}/></div><div className="account-factor-copy"><b>Google Authenticator / TOTP</b><small>{enabled?'Enabled · Required at password sign-in':'Optional · Password sign-in works without an authenticator'}</small></div><span className={enabled?'account-factor-on':'account-factor-off'}>{enabled?'ON':'OFF'}</span></div>
   {!enabled?<form className="account-security-form" onSubmit={beginEnrollment}><label>Confirm your password to enable authenticator<input type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password" required/></label><button className="account-security-primary" disabled={busy}>{busy?'Preparing setup…':'Set up authenticator'}</button></form>:
   <form className="account-security-form" onSubmit={disableAuthenticator}><label>Confirm your password to disable authenticator<input type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password" required/></label><button className="account-security-danger" disabled={busy}>{busy?'Updating…':'Disable authenticator'}</button></form>}
  </div>:null}
  {phase==='enrollment'?<div className="account-security-content">
   <div className="account-security-note"><KeyRound size={17}/><span>In Google Authenticator, choose <b>Enter a setup key</b>. Account: {user?.email||'RouterGuard account'} · Service: RouterGuard · Key type: Time based.</span></div>
   <label className="account-secret-label">Your private setup key</label><code className="account-secret">{secret}</code>
   <p className="account-security-muted">This key is sensitive. Do not send it to anyone or save it in a public place. Enter it only in your authenticator app.</p>
   {backupCodes.length>0?<div className="backup-code-panel"><div><b>One-time recovery codes</b><small>Save these offline now. Each code can be used once.</small></div><button type="button" onClick={copyCodes}><Copy size={14}/>{copied?'Copied':'Copy codes'}</button><div className="backup-code-grid">{backupCodes.map(item=><code key={item}>{item}</code>)}</div></div>:null}
   <form className="account-security-form" onSubmit={confirmEnrollment}><label>Enter the current 6-digit code to confirm setup<input value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,'').slice(0,6))} inputMode="numeric" autoComplete="one-time-code" placeholder="6-digit code" minLength={6} maxLength={6} required/></label><button className="account-security-primary" disabled={busy||code.length!==6}>{busy?'Verifying…':'Confirm and enable'}</button><button type="button" className="account-security-secondary" onClick={()=>{setPhase('signed-in');setSecret('');setBackupCodes([]);setCode('');}}>Cancel setup</button></form>
  </div>:null}
  {error&&<p className="account-security-error" role="alert">{error}</p>}
  {notice&&phase!=='signed-out'&&phase!=='checking'&&<p className="account-security-success" role="status">{notice}</p>}
 </section>;
}
