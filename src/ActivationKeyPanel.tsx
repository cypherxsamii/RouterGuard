import {useEffect,useState} from 'react';
import {KeyRound,ShieldCheck} from 'lucide-react';
import {getApiBase} from './apiBase';
const API=getApiBase();
export default function ActivationKeyPanel(){
 const [key,setKey]=useState('');const [plan,setPlan]=useState('basic');const [expires,setExpires]=useState('');const [busy,setBusy]=useState(false);const [message,setMessage]=useState('');const [error,setError]=useState('');
 async function load(){try{const r=await fetch(API+'/api/account/entitlement',{credentials:'include'});const d=await r.json();if(r.ok){setPlan(String(d.plan||'basic'));setExpires(d.expiresAt?String(d.expiresAt):'');}}catch{/* retain basic until service responds */}}
 useEffect(()=>{void load();},[]);
 async function redeem(e:React.FormEvent){e.preventDefault();setBusy(true);setError('');setMessage('');try{const r=await fetch(API+'/api/activation-keys/redeem',{method:'POST',credentials:'include',headers:{'content-type':'application/json'},body:JSON.stringify({key:key.trim()})});const d=await r.json();if(!r.ok)throw new Error(d.error||'Activation failed.');setPlan(String(d.plan));setExpires(String(d.expiresAt));setKey('');setMessage('Plan activated successfully.');}catch(err){setError(err instanceof Error?err.message:'Activation failed.');}finally{setBusy(false);}}
 return <div className="account-entitlement"><div className="account-entitlement-head"><b><ShieldCheck size={15}/> Current plan: {plan.toUpperCase()}</b>{expires&&<small>Valid until {new Date(expires).toLocaleString()}</small>}</div><form onSubmit={redeem} className="account-security-form"><label>Redeem activation key<input value={key} onChange={e=>setKey(e.target.value.toUpperCase())} placeholder="RG-…" autoComplete="off" maxLength={51} required/></label><button className="account-security-primary" disabled={busy||!key.trim()}><KeyRound size={14}/>{busy?'Activating…':'Activate plan'}</button></form>{message&&<p className="account-security-success">{message}</p>}{error&&<p className="account-security-error">{error}</p>}</div>;
}
