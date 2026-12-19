import {useEffect,useState} from 'react';
import {getApiBase} from './apiBase';
import {Clock3,KeyRound,ShieldCheck,Copy,RefreshCw,Ban,MailCheck} from 'lucide-react';

const API_BASE=getApiBase();
type KeyRow={id:string;plan:string;status:string;expiresAt:string;maxActivations:number;activationCount:number;maxRouters:number;createdAt:string;revokedAt?:string|null;revokeReason?:string|null};
type UserRow={id:string;name:string;email:string;emailVerified:boolean;createdAt:string;status:"active"|"disabled";reason?:string|null};
async function request(path:string,body?:Record<string,unknown>){
 if(!API_BASE) throw new Error('Account service is not configured for this preview.');
 const response=await fetch(API_BASE+path,{method:body?'POST':'GET',credentials:'include',headers:body?{'content-type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined});
 const data=await response.json().catch(()=>({error:'Unexpected server response'}));
 if(!response.ok)throw new Error(data.error||data.message||'Request failed');
 return data;
}
export default function AdminPanel(){
 const [plan,setPlan]=useState('advanced');const [days,setDays]=useState('30');const [maxUses,setMaxUses]=useState('1');const [maxRouters,setMaxRouters]=useState('1');
 const [keys,setKeys]=useState<KeyRow[]>([]);const [refreshing,setRefreshing]=useState(false);const [users,setUsers]=useState<UserRow[]>([]);const [issued,setIssued]=useState('');const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [notice,setNotice]=useState('');
 async function load(){try{const data=await request('/api/admin/activation-keys');setKeys(Array.isArray(data.keys)?data.keys:[]);setError('');return true;}catch(e){setError(e instanceof Error?e.message:'Could not load keys.');return false;}}
 async function refreshKeys(){setRefreshing(true);setNotice('');const ok=await load();if(ok)setNotice('Activation key list refreshed.');setRefreshing(false);}
 async function loadUsers(){try{const data=await request('/api/admin/users');setUsers(Array.isArray(data.users)?data.users:[]);setUsersError('');}catch(e){setUsersError(e instanceof Error?e.message:'Could not load accounts.');}}
 const [usersError,setUsersError]=useState('');
 const [emailTestBusy,setEmailTestBusy]=useState(false);const [emailTestResult,setEmailTestResult]=useState('');const [emailTestError,setEmailTestError]=useState('');
 useEffect(()=>{void load();void loadUsers();},[]);
 async function testEmail(){setEmailTestBusy(true);setEmailTestResult('');setEmailTestError('');try{const data=await request('/api/admin/email/test',{});setEmailTestResult(data.status==='accepted'?'Gmail accepted the test message. Check your inbox and spam folder.':'Test request completed. Check the response and Worker logs.');}catch(e){setEmailTestError(e instanceof Error?e.message:'Gmail delivery test failed.');}finally{setEmailTestBusy(false);}}
 async function create(){setBusy(true);setError('');setNotice('');setIssued('');try{const data=await request('/api/admin/activation-keys',{plan,days:Number(days),maxActivations:Number(maxUses),maxRouters:Number(maxRouters)});setIssued(String(data.key));setNotice('Key created. Copy it now; the server stores only its hash.');await load();}catch(e){setError(e instanceof Error?e.message:'Key creation failed.');}finally{setBusy(false);}}
 async function revoke(id:string){const reason=window.prompt('Reason for revoking this key (required):');if(!reason?.trim())return;setBusy(true);setError('');try{await request('/api/admin/activation-keys/'+id+'/revoke',{reason:reason.trim()});setNotice('Activation key revoked.');await load();}catch(e){setError(e instanceof Error?e.message:'Revocation failed.');}finally{setBusy(false);}}
 async function copy(){try{await navigator.clipboard.writeText(issued);setNotice('Key copied. Store it securely; it will not be shown again.');}catch{setError('Clipboard blocked. Select and copy the key manually.');}}
 async function setUserAccess(user:UserRow,action:'disable'|'enable'){
  let reason='';
  if(action==='disable'){const value=window.prompt('Reason for disabling this account (required):');if(!value?.trim())return;reason=value.trim();}
  setBusy(true);setUsersError('');setNotice('');
  try{await request('/api/admin/users/'+encodeURIComponent(user.id)+'/'+action,{reason});setNotice(action==='disable'?'Account disabled and active sessions revoked.':'Account re-enabled.');await loadUsers();}
  catch(e){setUsersError(e instanceof Error?e.message:'Could not update account access.');}
  finally{setBusy(false);}
 }
 return <section className="admin-console">
  <div className="defaults-heading"><div><span className="eyebrow">OWNER ADMINISTRATION</span><h2>Activation key management</h2><p>Create limited-use plan keys, review usage and revoke access.</p></div><span className="admin-preview"><ShieldCheck size={14}/> Server managed</span></div>
  <div className="defaults-warning"><ShieldCheck size={16}/><span>Only an authenticated admin with verified authenticator MFA can manage keys. Raw keys are shown once; the database stores SHA-256 hashes only.</span></div>
  <div className="defaults-group"><div className="admin-list-heading"><h3><MailCheck size={15}/> Gmail delivery check</h3><button className="save-defaults" disabled={emailTestBusy||busy} onClick={()=>void testEmail()}><MailCheck size={14}/>{emailTestBusy?'Sending test…':'Send test email to my admin address'}</button></div><p className="admin-section-note">Sends a test only to the verified email address on your current administrator account. Gmail acceptance does not guarantee inbox placement.</p>{emailTestError&&<p className="admin-action-error" role="alert">{emailTestError}</p>}{emailTestResult&&<p className="admin-action-notice" role="status">{emailTestResult}</p>}</div>
  <div className="defaults-group"><h3><KeyRound size={15}/> Create an activation key</h3>
   <div className="admin-fields"><label>Plan<select value={plan} onChange={e=>setPlan(e.target.value)}><option value="advanced">Advanced</option><option value="pro">Pro</option></select></label><label>Validity (days)<input type="number" min="1" max="3650" value={days} onChange={e=>setDays(e.target.value)}/></label><label>Allowed activations<input type="number" min="1" max="1000" value={maxUses} onChange={e=>setMaxUses(e.target.value)}/></label><label>Router limit<input type="number" min="1" max="100" value={maxRouters} onChange={e=>setMaxRouters(e.target.value)}/></label></div>
   <button className="save-defaults" disabled={busy||!API_BASE} onClick={create}><KeyRound size={15}/>{busy?'Working…':'Generate secure key'}</button>
   {issued&&<div className="activation-issued"><b>Copy this key now — it will not be shown again</b><code>{issued}</code><button className="save-defaults" onClick={copy}><Copy size={14}/> Copy key</button></div>}
  </div>
  <div className="defaults-group"><div className="admin-list-heading"><h3>Issued activation keys</h3><button type="button" className="admin-refresh" onClick={()=>void refreshKeys()} disabled={busy||refreshing}><RefreshCw size={13} className={refreshing?'is-spinning':''}/>{refreshing?'Refreshing…':'Refresh'}</button></div>
   {keys.length===0?<div className="admin-empty"><KeyRound size={22}/><b>No activation keys yet</b><p>New keys will appear here with usage and expiry details.</p></div>:<div className="activation-key-list">{keys.map(key=><article className="activation-key-row" key={key.id}><div><b>{key.plan.toUpperCase()} · {key.status.toUpperCase()}</b><small>Uses: {key.activationCount}/{key.maxActivations} · Router limit: {key.maxRouters??1} · Expires: {new Date(key.expiresAt).toLocaleString()}</small><small>Created: {new Date(key.createdAt).toLocaleString()}</small>{key.revokeReason&&<small>Reason: {key.revokeReason}</small>}</div>{key.status==='active'&&new Date(key.expiresAt)>new Date()&&<button className="admin-revoke" disabled={busy} onClick={()=>void revoke(key.id)}><Ban size={13}/> Revoke</button>}</article>)}</div>}
  </div>
  <div className="defaults-group">
   <div className="admin-list-heading"><h3><ShieldCheck size={15}/> Account access controls</h3><button className="admin-refresh" onClick={()=>void loadUsers()} disabled={busy}><RefreshCw size={13}/> Refresh</button></div>
   <p className="admin-section-note">Disable or restore a non-admin account. Disabling blocks future sign-ins and revokes its current sessions. Only the current access status is stored; no activity history is collected.</p>
   {usersError&&<p className="admin-action-error" role="alert">{usersError}</p>}
   {users.length===0&&!usersError?<div className="admin-empty"><ShieldCheck size={22}/><b>No user accounts to show</b><p>Registered non-administrator accounts will appear here.</p></div>:<div className="activation-key-list">{users.map(user=><article className="activation-key-row" key={user.id}><div><b>{user.name||'RouterGuard user'} · {user.status.toUpperCase()}</b><small>{user.email} · {user.emailVerified?'Email verified':'Email not verified'}</small><small>Joined: {new Date(user.createdAt).toLocaleDateString()}</small>{user.reason&&user.status==='disabled'&&<small>Disable reason: {user.reason}</small>}</div>{user.status==='disabled'?<button className="admin-refresh" disabled={busy} onClick={()=>void setUserAccess(user,'enable')}>Re-enable</button>:<button className="admin-revoke" disabled={busy} onClick={()=>void setUserAccess(user,'disable')}><Ban size={13}/> Disable</button>}</article>)}</div>}
  </div>
  {error&&<p className="admin-action-error" role="alert">{error}</p>}{notice&&<p className="admin-action-notice" role="status">{notice}</p>}
  <div className="defaults-group"><h3><Clock3 size={15}/> Key safeguards</h3><ul className="admin-requirements"><li>Keys expire automatically and have fixed activation and router-count limits.</li><li>Only verified accounts can redeem a key; each account can redeem a given key once.</li><li>Revoked keys immediately stop granting entitlements.</li><li>Only current account access status is stored; security and admin-action history are not stored.</li></ul></div>
 </section>;
}
