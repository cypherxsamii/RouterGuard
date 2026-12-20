import {useEffect,useState} from 'react';
import {Download,Network,ShieldAlert} from 'lucide-react';
import {
  clearActiveNetworkSession,
  readActiveNetworkSession,
  serializeNetworkSession,
  startNetworkSession,
  type NetworkSession
} from './networkSessionStore.mjs';

function downloadSession(session:NetworkSession){
  const blob=new Blob([serializeNetworkSession(session)],{type:'application/json'});
  const url=URL.createObjectURL(blob);
  const link=document.createElement('a');
  link.href=url;
  link.download='routerguard-network-session-'+session.gateway.replaceAll('.','-')+'.json';
  link.click();
  URL.revokeObjectURL(url);
}

export default function NetworkSessionBoundary({profileId,gateway}:{profileId:string;gateway:string}){
  const [session,setSession]=useState<NetworkSession|null>(()=>readActiveNetworkSession(localStorage));
  const [notice,setNotice]=useState('');
  useEffect(()=>{
    const current=readActiveNetworkSession(localStorage);
    if(!profileId){
      if(current?.records.length){
        const save=window.confirm('No router profile is selected. Save the current network session before clearing it? Choose Cancel to discard the unsaved session.');
        if(save)downloadSession(current);
      }
      clearActiveNetworkSession(localStorage);
      setSession(null);
      return;
    }
    if(current?.profileId===profileId&&current.gateway===gateway){
      setSession(current);
      return;
    }
    if(current?.records.length){
      const save=window.confirm('Network profile changed. Save the current session data before switching? Choose Cancel to discard unsaved session data.');
      if(save)downloadSession(current);
      else setNotice('Previous unsaved session data was discarded. The new profile starts with an empty session.');
    }else if(current){
      setNotice('Previous profile session ended. The new profile starts with an empty session.');
    }
    clearActiveNetworkSession(localStorage);
    try{setSession(startNetworkSession(localStorage,profileId,gateway));}
    catch{setSession(null);}
  },[profileId,gateway]);
  function save(){
    if(!session||!session.records.length)return;
    downloadSession(session);
    setNotice('Current network session exported to a local JSON file. It was not uploaded.');
  }
  return <section className="panel" aria-live="polite">
    <div className="paneltitle">
      <div><h2><Network size={17}/> Network session isolation</h2><p>Active data is scoped to the selected router profile in this browser.</p></div>
      <span className={'pill '+(session?'available':'unknown')}>{session?'Fresh profile session':'No active profile'}</span>
    </div>
    <div className="safe"><ShieldAlert size={16}/> Switching profiles starts an empty session. Archived files are never loaded into another profile automatically. This selected-profile boundary does not prove which Wi-Fi/SSID the device is physically connected to.</div>
    <div className="router-vault-meta">
      <span>Profile: {session?.profileId||'None'}</span>
      <span>Gateway: {session?.gateway||'Not selected'}</span>
      <span>Captured records: {session?.records.length??0}</span>
    </div>
    <div className="panelbottom">
      <span>{session?.records.length?'Session data is available to save.':'No verified monitoring records are available to save yet.'}</span>
      <button type="button" className="outline" onClick={save} disabled={!session||session.records.length===0}><Download size={14}/> Save current data</button>
    </div>
    {notice&&<p className="admin-action-notice" role="status">{notice}</p>}
  </section>;
}
