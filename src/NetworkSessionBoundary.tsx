import {useEffect,useState} from 'react';
import {Download,Network,ShieldAlert} from 'lucide-react';
import {
  clearActiveNetworkSession,
  readActiveNetworkSession,
  serializeNetworkSession,
  startNetworkSession,
  type NetworkSession
} from './networkSessionStore.mjs';

type VerifiedRouterAuthorization={
  status:'authorized';
  routerIdentity:string;
  sessionId:string;
  gateway:string;
  verifiedAt:string;
  expiresAt:string;
};

function isCurrentAuthorization(value:VerifiedRouterAuthorization|undefined,gateway:string):value is VerifiedRouterAuthorization{
  if(!value||value.status!=='authorized'||typeof value.routerIdentity!=='string'||!value.routerIdentity.trim()||typeof value.sessionId!=='string'||!value.sessionId.trim()||typeof value.gateway!=='string'||value.gateway!==gateway||typeof value.verifiedAt!=='string'||typeof value.expiresAt!=='string')return false;
  const verifiedAt=Date.parse(value.verifiedAt);
  const expiresAt=Date.parse(value.expiresAt);
  const now=Date.now();
  return Number.isFinite(verifiedAt)&&Number.isFinite(expiresAt)&&verifiedAt<=now&&expiresAt>now;
}
function downloadSession(session:NetworkSession){
  const blob=new Blob([serializeNetworkSession(session)],{type:'application/json'});
  const url=URL.createObjectURL(blob);
  const link=document.createElement('a');
  link.href=url;
  link.download='routerguard-network-session-'+session.gateway.replaceAll('.','-')+'.json';
  link.click();
  URL.revokeObjectURL(url);
}
export default function NetworkSessionBoundary({profileId,gateway,authorization}:{profileId:string;gateway:string;authorization?:VerifiedRouterAuthorization}){
  const [session,setSession]=useState<NetworkSession|null>(null);
  const [notice,setNotice]=useState('Waiting for a verified router authorization signal. A selected profile or reachable gateway does not start a monitoring session.');
  useEffect(()=>{
    const current=readActiveNetworkSession(localStorage);
    const authorized=isCurrentAuthorization(authorization,gateway);
    const sameAuthorization=authorized&&current?.profileId===profileId&&current.gateway===gateway&&
      current.routerIdentity===authorization.routerIdentity&&current.authorizationSessionId===authorization.sessionId;
    if(!authorized||!profileId){
      if(current?.records.length){
        const save=window.confirm('Router authorization is not verified or has ended. Save the current network session before clearing it? Choose Cancel to discard the unsaved session.');
        if(save)downloadSession(current);
        else setNotice('Previous session data was discarded because router authorization is not active.');
      }else if(current){
        setNotice('Previous router session ended. No data is available until router authorization is verified again.');
      }
      clearActiveNetworkSession(localStorage);
      setSession(null);
      return;
    }
    if(sameAuthorization){
      setSession(current);
      setNotice('Verified router authorization is active for this exact router session.');
      return;
    }
    if(current?.records.length){
      const save=window.confirm('Router identity or authorization session changed. Save the previous network data before starting a fresh session? Choose Cancel to discard it.');
      if(save)downloadSession(current);
      else setNotice('Previous session data was discarded. A new authorized router session is starting empty.');
    }
    clearActiveNetworkSession(localStorage);
    try{
      setSession(startNetworkSession(localStorage,profileId,gateway,new Date().toISOString(),{
        routerIdentity:authorization.routerIdentity,
        sessionId:authorization.sessionId
      }));
      setNotice('Verified router authorization is active. A fresh, isolated session has started.');
    }catch{
      setSession(null);
      setNotice('Could not start a session for the verified router authorization.');
    }
  },[profileId,gateway,authorization?.status,authorization?.routerIdentity,authorization?.sessionId,authorization?.verifiedAt,authorization?.expiresAt]);
  useEffect(()=>{
    if(!authorization||authorization.status!=='authorized')return;
    const delay=Date.parse(authorization.expiresAt)-Date.now();
    if(!Number.isFinite(delay)||delay<=0)return;
    const timer=window.setTimeout(()=>{
      const current=readActiveNetworkSession(localStorage);
      if(current?.authorizationSessionId!==authorization.sessionId)return;
      if(current.records.length){
        const save=window.confirm('Router authorization lease expired. Save the current network session before clearing it? Choose Cancel to discard the unsaved session.');
        if(save)downloadSession(current);
      }
      clearActiveNetworkSession(localStorage);
      setSession(null);
      setNotice('Router authorization expired. Network data is locked until the router adapter verifies access again.');
    },delay);
    return()=>window.clearTimeout(timer);
  },[authorization?.status,authorization?.sessionId,authorization?.expiresAt]);
  function save(){
    if(!session||!session.records.length)return;
    downloadSession(session);
    setNotice('Current network session exported to a local JSON file. It was not uploaded.');
  }
  return <section className="panel" aria-live="polite">
    <div className="paneltitle">
      <div><h2><Network size={17}/> Network session isolation</h2><p>Live session data is available only while a verified router authorization session is active.</p></div>
      <span className={'pill '+(session?'available':'unknown')}>{session?'Router authorized':'Awaiting router authorization'}</span>
    </div>
    <div className="safe"><ShieldAlert size={16}/> A saved profile, RouterGuard login, or reachable gateway alone never grants network-data access. When verified router authorization ends or changes, the active session is locked, and you can export or discard its local records. A new router session starts empty.</div>
    <div className="router-vault-meta">
      <span>Profile: {session?.profileId||'Not authorized'}</span>
      <span>Gateway: {session?.gateway||'Not authorized'}</span>
      <span>Captured records: {session?.records.length??0}</span>
    </div>
    <div className="panelbottom">
      <span>{session?.records.length?'Session data is available to save.':session?'No verified monitoring records are available to save yet.':'No network data is exposed until router authorization is verified.'}</span>
      <button type="button" className="outline" onClick={save} disabled={!session||session.records.length===0}><Download size={14}/> Save current data</button>
    </div>
    {notice&&<p className="admin-action-notice" role="status">{notice}</p>}
  </section>;
}
