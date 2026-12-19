import {useState} from 'react';
import {Send,ShieldCheck} from 'lucide-react';
import {getApiBase} from './apiBase';

const API=getApiBase();
type RequestKind='plan'|'contact'|'report';
export default function SupportRequestForm({kind='contact',defaultSubject='',title,description}:{kind?:RequestKind;defaultSubject?:string;title?:string;description?:string}){
 const [subject,setSubject]=useState(defaultSubject);
 const [reason,setReason]=useState('');
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState('');
 const [error,setError]=useState('');
 async function submit(event:React.FormEvent<HTMLFormElement>){
  event.preventDefault();setBusy(true);setNotice('');setError('');
  try{
   if(!API)throw new Error('Account service is not configured in this preview.');
   const response=await fetch(API+'/api/support/requests',{method:'POST',credentials:'include',headers:{'content-type':'application/json'},body:JSON.stringify({kind,subject:subject.trim(),reason:reason.trim()})});
   const data=await response.json().catch(()=>({error:'Unexpected server response'}));
   if(!response.ok)throw new Error(data.error||'Your request could not be sent.');
   setNotice('Your request has been sent. We will review it using your verified account email.');
   setReason('');
  }catch(e){setError(e instanceof Error?e.message:'Your request could not be sent.');}
  finally{setBusy(false);}
 }
 return <section className="support-request">
  <div className="support-request-heading"><ShieldCheck size={17}/><div><h3>{title|| (kind==='report'?'Report an issue':kind==='plan'?'Request plan access':'Contact RouterGuard')}</h3><p>{description||'Your verified signup email will be used for the reply. Do not include passwords, OTPs or router credentials.'}</p></div></div>
  <form onSubmit={submit}>
   <label>Subject<input value={subject} onChange={e=>setSubject(e.target.value)} minLength={3} maxLength={120} placeholder="Enter a subject" required/></label>
   <label>{kind==='report'?'Report details':'Reason'}<textarea value={reason} onChange={e=>setReason(e.target.value)} minLength={10} maxLength={5000} rows={5} placeholder={kind==='report'?'Describe what happened, what you expected, and any safe steps to reproduce it.':'Write your request or question here…'} required/></label>
   <button type="submit" disabled={busy||!API}><Send size={14}/>{busy?'Sending…':'Send request'}</button>
   {notice&&<p className="support-success" role="status">{notice}</p>}{error&&<p className="support-error" role="alert">{error}</p>}
  </form>
 </section>;
}
