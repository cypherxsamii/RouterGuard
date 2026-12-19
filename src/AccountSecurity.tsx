import {useEffect,useState,type FormEvent} from 'react';
import {Copy,Eye,EyeOff,KeyRound,LockKeyhole,Monitor,ShieldCheck,Smartphone} from 'lucide-react';
import ActivationKeyPanel from './ActivationKeyPanel';

import {getApiBase} from './apiBase';
const API_BASE=getApiBase();
type Phase='checking'|'signed-out'|'sign-up'|'otp'|'password-setup'|'signed-in'|'challenge'|'enrollment'|'forgot-password'|'reset-password'|'reset-complete';
type SessionUser={email?:string;name?:string;image?:string|null;twoFactorEnabled?:boolean};
type AccountSession={token:string;createdAt?:string;expiresAt?:string;ipAddress?:string;userAgent?:string};
type ApiResult=Record<string,unknown>;

async function authRequest(path:string,body?:Record<string,unknown>):Promise<ApiResult>{
 if(!API_BASE) throw new Error('Account service is not configured for this preview.');
 const response=await fetch(`${API_BASE}/api/auth/${path}`,{
  method:body?'POST':'GET',credentials:'include',
  headers:body?{'content-type':'application/json'}:undefined,
  body:body?JSON.stringify(body):undefined
 });
 const data=await response.json().catch(()=>({message:`The account service returned an unreadable response (HTTP ${response.status}). Please retry.`,error:`HTTP ${response.status}`})) as ApiResult;
 if(!response.ok) throw new Error(String(data.message||data.error||`Request failed (${response.status})`));
 return data;
}
function unwrap(value:ApiResult):ApiResult{return value.data&&typeof value.data==='object'?value.data as ApiResult:value;}
function readableError(error:unknown,fallback:string):string{const message=error instanceof Error?error.message.trim():'';return message&&message.length<=220?message:fallback;}
function getManualSecret(uri:string):string{
 try{return new URL(uri).searchParams.get('secret')||'';}catch{return '';}
}

type AccountSecurityProps={routeMode?:'login'|'signup'|'reset';onNavigate?:(path:string)=>void;onAuthenticated?:()=>void;onUnauthenticated?:()=>void};
export default function AccountSecurity({routeMode,onNavigate,onAuthenticated,onUnauthenticated}:AccountSecurityProps={}){
 const [phase,setPhase]=useState<Phase>('checking');
 const [user,setUser]=useState<SessionUser|null>(null);
 const [email,setEmail]=useState('');const [password,setPassword]=useState('');const [name,setName]=useState('');const [confirmPassword,setConfirmPassword]=useState('');const [showPassword,setShowPassword]=useState(false);const [showConfirm,setShowConfirm]=useState(false);
 const [code,setCode]=useState('');const [secret,setSecret]=useState('');const [backupMode,setBackupMode]=useState(false);
 const [backupCodes,setBackupCodes]=useState<string[]>([]);
 const [notice,setNotice]=useState('');const [error,setError]=useState('');const [resetToken,setResetToken]=useState('');const [resetRequestSent,setResetRequestSent]=useState(false);
 const [busy,setBusy]=useState(false);const [copied,setCopied]=useState(false);const [profileName,setProfileName]=useState('');const [profileImage,setProfileImage]=useState('');const [currentPassword,setCurrentPassword]=useState('');const [newPassword,setNewPassword]=useState('');const [confirmNewPassword,setConfirmNewPassword]=useState('');
 const [newEmail,setNewEmail]=useState('');const [currentEmailOtp,setCurrentEmailOtp]=useState('');const [newEmailOtp,setNewEmailOtp]=useState('');const [emailChangeStage,setEmailChangeStage]=useState('idle');
 const [sessions,setSessions]=useState<AccountSession[]>([]);const [currentSessionToken,setCurrentSessionToken]=useState('');const [sessionsLoading,setSessionsLoading]=useState(false);

 async function loadSessions(){
  setSessionsLoading(true);
  try{const result=await authRequest('list-sessions');const rows=Array.isArray(result)?result:Array.isArray(result.sessions)?result.sessions:[];setSessions(rows.filter((item):item is AccountSession=>Boolean(item&&typeof item==='object'&&typeof (item as AccountSession).token==='string')));}
  finally{setSessionsLoading(false);}
 }
 async function refreshSession(){
  const result=await authRequest('get-session');
  const payload=(result.data&&typeof result.data==='object'?result.data:result) as ApiResult;
  const session=(payload.session&&typeof payload.session==='object'?payload.session:payload) as ApiResult;
  const accountValue=payload.user??session.user;
  setCurrentSessionToken(typeof session.token==='string'?session.token:'');
  const account=accountValue&&typeof accountValue==='object'?accountValue as SessionUser:null;
  if(account){setUser(account);setProfileName(account.name||'');setProfileImage(account.image||'');setPhase('signed-in');setNotice('');onAuthenticated?.();try{await loadSessions();}catch{setSessions([]);}}
  else{setUser(null);setPhase(routeMode==='signup'?'sign-up':'signed-out');setNotice(routeMode==='signup'?'Create your RouterGuard account.':'Sign in to manage account security.');onUnauthenticated?.();}
 }
 useEffect(()=>{if(routeMode==='reset'){const params=new URLSearchParams(window.location.search);const token=params.get('token')||'';setResetToken(token);setPhase(token&&!params.get('error')?'reset-password':'reset-complete');setNotice(token&&!params.get('error')?'Choose a new password for your RouterGuard account.':'This password-reset link is invalid or has expired. Request a new link.');return;}if(!API_BASE){setPhase(routeMode==='signup'?'sign-up':'signed-out');setNotice('This preview is isolated. Configure a dedicated non-production account API before testing sign-in or registration.');return;}refreshSession().catch(()=>{setPhase(routeMode==='signup'?'sign-up':'signed-out');setNotice('We are unable to connect right now. Please try again later.');});},[]);

 const passwordRules=[{label:'At least 12 characters',ok:password.length>=12},{label:'Uppercase letter',ok:/[A-Z]/.test(password)},{label:'Lowercase letter',ok:/[a-z]/.test(password)},{label:'Number',ok:/[0-9]/.test(password)},{label:'Special character',ok:/[^A-Za-z0-9]/.test(password)}];
 const passwordValid=passwordRules.every(rule=>rule.ok);
 async function signUp(event:FormEvent<HTMLFormElement>){event.preventDefault();const normalizedEmail=email.trim().toLowerCase();setEmail(normalizedEmail);setBusy(true);setError('');try{await authRequest('email-otp/send-verification-otp',{email:normalizedEmail,type:'sign-in'});setCode('');setPhase('otp');setNotice('A 6-digit verification code has been sent. Check your inbox, then Junk or Spam if it is missing.');}catch(e){setError(readableError(e,'We could not send your verification code. Check your details and try again.'));}finally{setBusy(false);}}
 async function verifySignupOtp(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setError('');
  try{await authRequest('sign-in/email-otp',{email,otp:code,name});setCode('');setPhase('password-setup');setNotice('Email verified. Now create a password to finish setting up your account.');}
  catch(e){setError(readableError(e,'That code could not be verified. Check it and try again.'));}
  finally{setBusy(false);}
 }
 async function finishPasswordSetup(event:FormEvent<HTMLFormElement>){event.preventDefault();setBusy(true);setError('');if(!passwordValid||password!==confirmPassword){setError(password!==confirmPassword?'Passwords do not match.':'Meet all password requirements first.');setBusy(false);return;}try{await authRequest('account/set-password',{newPassword:password});setPassword('');setConfirmPassword('');await refreshSession();setNotice('Account created successfully.');}catch(e){setError(readableError(e,'We could not complete account creation. Please try again.'));}finally{setBusy(false);}}

 async function requestPasswordReset(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setError('');setNotice('');
  try{await authRequest('request-password-reset',{email:email.trim().toLowerCase(),redirectTo:window.location.origin+'/reset-password'});setNotice('If an account exists for that email, a password-reset link has been sent. Check your inbox and Junk or Spam folder.');setResetRequestSent(true);setPhase('reset-complete');}
  catch(e){setError(readableError(e,'We could not process the password-reset request. Please try again shortly.'));}
  finally{setBusy(false);}
 }
 async function finishPasswordReset(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setError('');
  const valid=newPassword.length>=12&&newPassword.length<=128&&/[A-Z]/.test(newPassword)&&/[a-z]/.test(newPassword)&&/[0-9]/.test(newPassword)&&/[^A-Za-z0-9]/.test(newPassword);
  if(!valid||newPassword!==confirmNewPassword||!resetToken){setError(!resetToken?'This reset link is invalid or expired. Request a new one.':newPassword!==confirmNewPassword?'Passwords do not match.':'Use 12–128 characters with uppercase, lowercase, a number and a special character.');setBusy(false);return;}
  try{await authRequest('reset-password',{newPassword,token:resetToken});setNewPassword('');setConfirmNewPassword('');setResetToken('');setResetRequestSent(true);setPhase('reset-complete');setNotice('Your password has been reset. All existing sessions have been revoked. You can now sign in with your new password.');}
  catch(e){setError(readableError(e,'The reset link may have expired or already been used. Request a new password-reset link.'));}
  finally{setBusy(false);}
 }

 async function signIn(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setError('');
  try{
   const result=unwrap(await authRequest('sign-in/email',{email,password,rememberMe:true}));
   setPassword('');
   if(result.twoFactorRedirect){setPhase('challenge');setNotice('Enter the code from your authenticator app or a one-time backup code.');}
   else await refreshSession();
  }catch(e){setError(readableError(e,'We could not sign you in. Check your email and password, then try again.'));}
  finally{setBusy(false);}
 }
 async function verifyChallenge(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setError('');
  try{await authRequest(backupMode?'two-factor/verify-backup-code':'two-factor/verify-totp',backupMode?{code}:{code,trustDevice:false});setCode('');setBackupMode(false);await refreshSession();}
  catch(e){setError(readableError(e,'The verification code was not accepted. Please try again.'));}
  finally{setBusy(false);}
 }
 async function beginEnrollment(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setError('');setNotice('');
  try{
   const result=unwrap(await authRequest('two-factor/enable',{password,issuer:'RouterGuard'}));
   const uri=String(result.totpURI||'');const codes=Array.isArray(result.backupCodes)?result.backupCodes.map(String):[];
   const key=getManualSecret(uri);
   if(!key) throw new Error('The authenticator setup response did not include a valid TOTP secret.');
   setSecret(key);setBackupCodes(codes);setPassword('');setCode('');setPhase('enrollment');
  }catch(e){setError(readableError(e,'Authenticator setup could not be started. Please try again.'));}
  finally{setBusy(false);}
 }
 async function confirmEnrollment(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setError('');
  try{
   await authRequest('two-factor/verify-totp',{code,trustDevice:false});
   setCode('');setSecret('');setBackupCodes([]);await refreshSession();setNotice('Authenticator enabled. Future password sign-ins will require a code.');
  }catch(e){setError(readableError(e,'The authenticator code was not accepted. Please try again.'));}
  finally{setBusy(false);}
 }
 async function disableAuthenticator(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setError('');
  try{
   await authRequest('two-factor/disable',{password});
   setPassword('');setBackupCodes([]);await refreshSession();setNotice('Security settings updated.');
  }catch(e){setError(readableError(e,'We could not update your security settings. Please try again.'));}
  finally{setBusy(false);}
 }

 async function beginEmailChange(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setError('');setNotice('');
  const candidate=newEmail.trim().toLowerCase();
  if(!user?.email||!candidate||candidate===user.email.toLowerCase()){setError('Enter a different, valid email address.');setBusy(false);return;}
  try{await authRequest('email-otp/send-verification-otp',{email:user.email,type:'email-verification'});setNewEmail(candidate);setCurrentEmailOtp('');setNewEmailOtp('');setEmailChangeStage('verify-current');setNotice('A verification code was sent to your current email address.');}
  catch(e){setError(readableError(e,'We could not start the email-change request. Please try again.'));}
  finally{setBusy(false);}
 }
 async function verifyCurrentEmailForChange(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setError('');
  try{await authRequest('email-otp/request-email-change',{newEmail:newEmail.trim().toLowerCase(),otp:currentEmailOtp.trim()});setCurrentEmailOtp('');setEmailChangeStage('verify-new');setNotice('Your current email is verified. A code has been sent to the new address.');}
  catch(e){setError(readableError(e,'The current-email code was not accepted, or the new address is unavailable.'));}
  finally{setBusy(false);}
 }
 async function confirmNewEmail(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setError('');
  try{await authRequest('email-otp/change-email',{newEmail:newEmail.trim().toLowerCase(),otp:newEmailOtp.trim()});const confirmed=newEmail.trim().toLowerCase();setEmailChangeStage('idle');setNewEmail('');setCurrentEmailOtp('');setNewEmailOtp('');await refreshSession();setUser(current=>current?{...current,email:confirmed}:current);setNotice('Email address changed and verified successfully. Security alerts were scheduled for both email addresses.');}
  catch(e){setError(readableError(e,'The new-email code was not accepted. Request a new code and try again.'));}
  finally{setBusy(false);}
 }
 async function saveProfile(event:FormEvent<HTMLFormElement>){event.preventDefault();setBusy(true);setError('');try{const result=unwrap(await authRequest('update-user',{name:profileName.trim(),image:profileImage||null}));const next=(result.user&&typeof result.user==='object'?result.user:result) as SessionUser;setUser(current=>({...current,...next,name:profileName.trim(),image:profileImage||null}));setNotice('Profile updated successfully.');}catch(e){setError(readableError(e,'We could not update your profile. Please try again.'));}finally{setBusy(false);}}
 function chooseProfileImage(file?:File){if(!file)return;if(!['image/jpeg','image/png','image/webp'].includes(file.type)){setError('Choose a JPG, PNG or WebP image.');return;}if(file.size>300*1024){setError('Profile images must be 300 KB or smaller.');return;}const reader=new FileReader();reader.onload=()=>{if(typeof reader.result==='string')setProfileImage(reader.result);};reader.onerror=()=>setError('We could not read that image.');reader.readAsDataURL(file);}
 async function changeAccountPassword(event:FormEvent<HTMLFormElement>){event.preventDefault();setBusy(true);setError('');if(newPassword.length<12||newPassword.length>128||!/[A-Z]/.test(newPassword)||!/[a-z]/.test(newPassword)||!/[0-9]/.test(newPassword)||!/[^A-Za-z0-9]/.test(newPassword)){setError('Use 12–128 characters with uppercase, lowercase, a number and a special character.');setBusy(false);return;}if(newPassword!==confirmNewPassword){setError('New passwords do not match.');setBusy(false);return;}try{await authRequest('change-password',{currentPassword,newPassword,revokeOtherSessions:true});setCurrentPassword('');setNewPassword('');setConfirmNewPassword('');setNotice('Password changed. A security notification will be sent to your account email.');}catch(e){setError(readableError(e,'We could not change your password. Check your current password and try again.'));}finally{setBusy(false);}}
 async function signOut(){
  setBusy(true);try{await authRequest('sign-out',{});}catch{/* Session may already be expired. */}
  setUser(null);setCurrentSessionToken('');setSessions([]);setPassword('');setCode('');setSecret('');setBackupCodes([]);setPhase('signed-out');setNotice('Signed out.');onUnauthenticated?.();
  setBusy(false);
 }
 async function revokeAccountSession(token:string){
  setBusy(true);setError('');setNotice('');
  try{await authRequest('revoke-session',{token});if(token===currentSessionToken){setUser(null);setCurrentSessionToken('');setSessions([]);setPhase('signed-out');setNotice('This device has been signed out.');onUnauthenticated?.();}else{await loadSessions();setNotice('Selected device session was revoked.');}}
  catch(e){setError(readableError(e,'We could not revoke that session. Refresh and try again.'));}
  finally{setBusy(false);}
 }
 async function revokeOtherAccountSessions(){
  setBusy(true);setError('');setNotice('');
  try{await authRequest('revoke-other-sessions',{});await loadSessions();setNotice('All other active sessions have been signed out.');}
  catch(e){setError(readableError(e,'We could not revoke the other sessions. Your sign-in may need to be refreshed.'));}
  finally{setBusy(false);}
 }
 async function copyCodes(){
  try{await navigator.clipboard.writeText(backupCodes.join('\n'));setCopied(true);}catch{setError('Clipboard access was blocked. Copy the codes manually.');}
 }
 const enabled=Boolean(user?.twoFactorEnabled);
 return <section className="account-security panel">
  
  
  {phase==='checking'?<p className="account-security-note">{notice}</p>:null}
  {phase==='signed-out'||phase==='sign-up'?<div className="account-security-content">
   <div className="account-security-note"><LockKeyhole size={16}/><span>Guest mode works without an account. New accounts must verify their email with a one-time code before signing in.</span></div>
   {phase==='sign-up'?<form className="account-security-form" onSubmit={signUp}>
    <label>Full name<input value={name} onChange={e=>setName(e.target.value)} autoComplete="name" maxLength={80} required/></label>
    <label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" required/></label>
    <p className="account-security-muted">First verify your email. You will create your password in the next step.</p>
    <button className="account-security-primary" disabled={busy||!API_BASE}>{busy?'Sending code…':'Send verification code'}</button><button type="button" className="account-security-secondary" onClick={()=>onNavigate?onNavigate('/signin'):setPhase('signed-out')}>Back to sign in</button>
   </form>:<><form className="account-security-form" onSubmit={signIn}>
    <label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="username" required/></label>
    <label>Password<div className="password-input-wrap"><input type={showPassword?'text':'password'} value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password" required/><button type="button" className="password-visibility" onClick={()=>setShowPassword(v=>!v)} aria-label={showPassword?'Hide password':'Show password'}>{showPassword?<EyeOff size={16}/>:<Eye size={16}/>}</button></div></label>
    <button className="account-security-primary" disabled={busy||!API_BASE}>{busy?'Please wait…':'Sign in to account'}</button>
   </form><button type="button" className="account-security-secondary" onClick={()=>{setPhase('forgot-password');setError('');setNotice('Enter your account email and we will send a secure reset link if the account exists.');}}>Forgot password?</button></>}
   {notice&&<p className="account-security-muted">{notice}</p>}
  </div>:null}

  {phase==='forgot-password'?<form className="account-security-form" onSubmit={requestPasswordReset}>
   <div className="account-security-note"><LockKeyhole size={16}/><span>We will send a time-limited password-reset link if an account matches this email address.</span></div>
   <label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" required/></label>
   <button className="account-security-primary" disabled={busy||!API_BASE||!email.trim()}>{busy?'Sending…':'Send reset link'}</button>
   <button type="button" className="account-security-secondary" disabled={busy} onClick={()=>{setPhase('signed-out');setError('');setNotice('Sign in to manage account security.');}}>Back to login</button>
  </form>:null}
  {phase==='reset-password'?<form className="account-security-form" onSubmit={finishPasswordReset}>
   <div className="account-security-note"><ShieldCheck size={16}/><span>Choose a new password. For your protection, the reset link can only be used once.</span></div>
   <label>New password<input type="password" value={newPassword} onChange={e=>setNewPassword(e.target.value)} autoComplete="new-password" minLength={12} maxLength={128} required/></label>
   <div className="password-rules">{[{label:'At least 12 characters',ok:newPassword.length>=12},{label:'Uppercase letter',ok:/[A-Z]/.test(newPassword)},{label:'Lowercase letter',ok:/[a-z]/.test(newPassword)},{label:'Number',ok:/[0-9]/.test(newPassword)},{label:'Special character',ok:/[^A-Za-z0-9]/.test(newPassword)}].map(r=><span className={r.ok?'password-rule-ok':'password-rule-pending'} key={r.label}>{r.ok?'✓':'○'} {r.label}</span>)}</div>
   <label>Confirm new password<input type="password" value={confirmNewPassword} onChange={e=>setConfirmNewPassword(e.target.value)} autoComplete="new-password" required/></label>
   <button className="account-security-primary" disabled={busy||!resetToken||newPassword.length<12||newPassword!==confirmNewPassword}>{busy?'Updating password…':'Reset password'}</button>
  </form>:null}
  {phase==='reset-complete'?<div className="account-security-content"><p className="account-security-muted">{notice}</p>{!resetRequestSent&&!resetToken?<button type="button" className="account-security-secondary" onClick={()=>{setPhase('forgot-password');setError('');setNotice('Enter your account email to request a new reset link.');}}>Request another reset link</button>:null}<button type="button" className="account-security-primary" onClick={()=>onNavigate?onNavigate('/signin'):setPhase('signed-out')}>Go to login</button></div>:null}

  {phase==='otp'?<form className="account-security-form" onSubmit={verifySignupOtp}>
   <div className="account-security-note"><ShieldCheck size={16}/><span>Enter the 6-digit code sent to <b>{email}</b>. It expires in 5 minutes and allows 3 attempts. Check your inbox; if it is missing, check your Junk or Spam folder.</span></div>
   <label>Email verification code<input value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,'').slice(0,6))} inputMode="numeric" autoComplete="one-time-code" placeholder="6-digit code" minLength={6} maxLength={6} required/></label>
   <button className="account-security-primary" disabled={busy||code.length!==6}>{busy?'Verifying…':'Verify email'}</button>
   <button type="button" className="account-security-secondary" disabled={busy} onClick={async()=>{setBusy(true);setError('');try{await authRequest('email-otp/send-verification-otp',{email,type:'sign-in'});setNotice('A new verification code has been sent. Check your inbox, Junk or Spam folder.');}catch(e){setError(readableError(e,'We could not send a new code. Please try again shortly.'));}finally{setBusy(false);}}}>Resend code</button>
  </form>:null}
  {phase==='password-setup'?<form className="account-security-form" onSubmit={finishPasswordSetup}>
   <div className="account-security-note"><ShieldCheck size={16}/><span>Email verified for <b>{email}</b>. Set a strong password to complete account creation.</span></div>
   <label>Create password<div className="password-input-wrap"><input type={showPassword?'text':'password'} value={password} onChange={e=>setPassword(e.target.value)} autoComplete="new-password" minLength={12} maxLength={128} required/><button type="button" className="password-visibility" onClick={()=>setShowPassword(v=>!v)} aria-label={showPassword?'Hide password':'Show password'}>{showPassword?<EyeOff size={16}/>:<Eye size={16}/>}</button></div></label>
   <div className="password-rules">{passwordRules.map(r=><span className={r.ok?'password-rule-ok':'password-rule-pending'} key={r.label}>{r.ok?'✓':'○'} {r.label}</span>)}</div>
   <label>Confirm password<input type="password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} autoComplete="new-password" required/></label>
   <button className="account-security-primary" disabled={busy||!passwordValid||password!==confirmPassword}>{busy?'Saving…':'Complete account'}</button>
  </form>:null}
  {phase==='challenge'?<form className="account-security-form" onSubmit={verifyChallenge}>
   <p className="account-security-muted">Two-step verification is enabled on this account. Your account session will not be created until verification succeeds.</p>
   <label>{backupMode?'One-time backup code':'Authenticator code'}<input value={code} onChange={e=>setCode(backupMode?e.target.value.slice(0,32):e.target.value.replace(/\D/g,'').slice(0,6))} inputMode={backupMode?'text':'numeric'} autoComplete="one-time-code" placeholder={backupMode?'Enter a recovery code':'6-digit code'} minLength={backupMode?8:6} maxLength={backupMode?32:6} required/></label>
   <button className="account-security-primary" disabled={busy||(backupMode?code.length<8:code.length!==6)}>{busy?'Verifying…':'Verify code'}</button><button type="button" className="account-security-secondary" onClick={()=>{setBackupMode(v=>!v);setCode('');}}>{backupMode?'Use authenticator code':'Use a backup code instead'}</button>
  </form>:null}
  {phase==='signed-in'?<div className="account-security-content">
   <div className="account-security-user"><div><b>{user?.email||'Signed-in account'}</b><small>Authenticated RouterGuard account</small></div><button type="button" onClick={signOut} disabled={busy}>Sign out</button></div>

   <div className="profile-settings-section"><div className="profile-section-heading"><b>Profile</b><span>Personal account details</span></div><form className="account-security-form" onSubmit={saveProfile}><div className="profile-image-editor"><div className="profile-avatar">{profileImage?<img src={profileImage} alt="Profile preview"/>:<span>{(profileName||user?.email||'U').trim().charAt(0).toUpperCase()}</span>}</div><label className="profile-upload">Choose picture<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>chooseProfileImage(e.target.files?.[0])}/></label><small>JPG, PNG or WebP · Up to 300 KB</small></div><label>Display name<input value={profileName} onChange={e=>setProfileName(e.target.value)} maxLength={80} required/></label><button className="account-security-primary" disabled={busy||!profileName.trim()}>Save profile</button></form></div>
   <div className='profile-settings-section'><div className='profile-section-heading'><b>Email address</b><span>Verify both the current and new inbox</span></div>
    {emailChangeStage==='idle'?<form className='account-security-form' onSubmit={beginEmailChange}>
     <label>Current email<input value={user?.email||''} readOnly disabled/></label>
     <label>New email address<input type='email' value={newEmail} onChange={e=>setNewEmail(e.target.value)} autoComplete='email' required/></label>
     <p className='account-security-muted'>We will send one code to your current email first, then a second code to your new email. Your account address changes only after both checks succeed.</p>
     <button className='account-security-primary' disabled={busy||!newEmail.trim()}>Start email change</button>
    </form>:null}
    {emailChangeStage==='verify-current'?<form className='account-security-form' onSubmit={verifyCurrentEmailForChange}>
     <p className='account-security-muted'>Enter the code sent to your current address: <b>{user?.email}</b>.</p>
     <label>Current email verification code<input value={currentEmailOtp} onChange={e=>setCurrentEmailOtp(e.target.value.replace(/\D/g,'').slice(0,6))} inputMode='numeric' autoComplete='one-time-code' minLength={6} maxLength={6} required/></label>
     <button className='account-security-primary' disabled={busy||currentEmailOtp.length!==6}>Verify current email and send new code</button>
     <button type='button' className='account-security-secondary' disabled={busy} onClick={()=>{setEmailChangeStage('idle');setCurrentEmailOtp('');setNewEmailOtp('');}}>Cancel</button>
    </form>:null}
    {emailChangeStage==='verify-new'?<form className='account-security-form' onSubmit={confirmNewEmail}>
     <p className='account-security-muted'>Enter the code sent to your new address: <b>{newEmail}</b>. Your account email has not changed yet.</p>
     <label>New email verification code<input value={newEmailOtp} onChange={e=>setNewEmailOtp(e.target.value.replace(/\D/g,'').slice(0,6))} inputMode='numeric' autoComplete='one-time-code' minLength={6} maxLength={6} required/></label>
     <button className='account-security-primary' disabled={busy||newEmailOtp.length!==6}>Confirm new email</button>
     <button type='button' className='account-security-secondary' disabled={busy} onClick={()=>{setEmailChangeStage('idle');setCurrentEmailOtp('');setNewEmailOtp('');}}>Cancel</button>
    </form>:null}
   </div>
   <div className="profile-settings-section"><div className="profile-section-heading"><b>Active sessions</b><span>Devices currently signed in to this account</span></div>
    <div className="account-security-session-tools"><button type="button" className="account-security-secondary" onClick={()=>loadSessions().catch(e=>setError(readableError(e,'Could not load active sessions.')))} disabled={busy||sessionsLoading}>{sessionsLoading?'Refreshing…':'Refresh sessions'}</button><button type="button" className="account-security-danger" onClick={revokeOtherAccountSessions} disabled={busy||sessionsLoading||sessions.filter(item=>item.token!==currentSessionToken).length===0}>Sign out other devices</button></div>
    {sessionsLoading?<p className="account-security-muted">Loading active sessions…</p>:sessions.length===0?<p className="account-security-muted">No active session details are available. Refresh to try again.</p>:<div className="account-security-session-list">{sessions.map((item,index)=><article className="account-security-session" key={item.token}><div className="account-security-session-icon"><Monitor size={18}/></div><div className="account-security-session-copy"><b>{item.token===currentSessionToken?'This device':'Signed-in device'}</b><small>{item.userAgent||'Browser details unavailable'}</small><small>IP: {item.ipAddress||'Unavailable'}</small><small>Signed in: {item.createdAt?new Date(item.createdAt).toLocaleString():'Unknown'}</small><small>Expires: {item.expiresAt?new Date(item.expiresAt).toLocaleString():'Unknown'}</small></div>{item.token===currentSessionToken?<span className="account-security-session-current">Current</span>:<button type="button" className="account-security-danger" disabled={busy} onClick={()=>revokeAccountSession(item.token)}>Revoke</button>}</article>)}</div>}
    <p className="account-security-muted">Session tokens are never displayed. If you do not recognize a device, revoke it and change your password.</p>
   </div>
   <div className="profile-settings-section"><div className="profile-section-heading"><b>Password</b><span>Update sign-in password</span></div><form className="account-security-form" onSubmit={changeAccountPassword}><label>Current password<input type="password" value={currentPassword} onChange={e=>setCurrentPassword(e.target.value)} autoComplete="current-password" required/></label><label>New password<input type="password" value={newPassword} onChange={e=>setNewPassword(e.target.value)} autoComplete="new-password" required/></label><label>Confirm new password<input type="password" value={confirmNewPassword} onChange={e=>setConfirmNewPassword(e.target.value)} autoComplete="new-password" required/></label><button className="account-security-primary" disabled={busy||!currentPassword||!newPassword||!confirmNewPassword}>Change password</button></form></div>
   <ActivationKeyPanel/>
   <div className="account-factor-row"><div className="account-factor-icon"><Smartphone size={19}/></div><div className="account-factor-copy"><b>Google Authenticator / TOTP</b><small>{enabled?'Enabled · Required at password sign-in':'Not enabled'}</small></div><span className={enabled?'account-factor-on':'account-factor-off'}>{enabled?'ON':'OFF'}</span></div>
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
