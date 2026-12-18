import {useEffect,useState} from 'react';
import {Check,History,LockKeyhole,RotateCcw,Save,ShieldCheck} from 'lucide-react';
type Defaults={readOnly:boolean;confirmChanges:boolean;notifyNewDevice:boolean;guestAccess:boolean;quotaAction:'suspend'|'notify';defaultQuota:string;defaultExpiry:string};
const initial:Defaults={readOnly:true,confirmChanges:true,notifyNewDevice:true,guestAccess:false,quotaAction:'suspend',defaultQuota:'5 GB',defaultExpiry:'30 days'};
import {getApiBase} from './apiBase';
import {networkSettingsStorageKey} from './networkSettingsScope.mjs';
const API_BASE=getApiBase();
function readStored(key:string):Partial<Defaults>|null{try{const raw=localStorage.getItem(key);return raw?JSON.parse(raw):null}catch{return null}}
async function currentNetworkStorageKey(profileId:string):Promise<string>{
 if(!profileId)throw new Error('Select or create a router profile first. Settings are kept separate for each router.');
 if(!API_BASE)throw new Error('The API base URL is not configured.');
 const response=await fetch(API_BASE+'/api/network/context',{credentials:'include',cache:'no-store'});
 if(!response.ok)throw new Error('Could not identify the current network.');
 const data=await response.json() as {publicIp?:unknown};
 if(typeof data.publicIp!=='string'||!data.publicIp.trim())throw new Error('The current public IP is unavailable.');
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(data.publicIp.trim()));
 const fingerprint=Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
 return networkSettingsStorageKey(profileId,fingerprint)!;
}
export default function DefaultSettings({profileId}:{profileId:string}){
 const [value,setValue]=useState<Defaults>(initial);const [saved,setSaved]=useState(false);const [confirmReset,setConfirmReset]=useState(false);const [canUndo,setCanUndo]=useState(false);const [notice,setNotice]=useState('Checking this network…');const [storageKey,setStorageKey]=useState<string|null>(null);const [loading,setLoading]=useState(true);
 useEffect(()=>{let active=true;setLoading(true);setStorageKey(null);setNotice('Checking the selected router…');void currentNetworkStorageKey(profileId).then(key=>{if(!active)return;setStorageKey(key);setValue({...initial,...(readStored(key)??{})});setCanUndo(!!readStored(key+':last-reset'));setNotice('');}).catch(error=>{if(!active)return;setStorageKey(null);setNotice(error instanceof Error?error.message:'Could not identify this network. Settings are not loaded or saved to avoid mixing networks.');}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;}},[profileId]);
 function update<K extends keyof Defaults>(key:K,next:Defaults[K]){setValue(v=>({...v,[key]:next}));setSaved(false);setNotice('')}
 function save(){if(!storageKey){setNotice('Network identity is unavailable. Defaults were not saved.');return}try{localStorage.setItem(storageKey,JSON.stringify(value));setSaved(true);setNotice('')}catch{setNotice('Could not save in this browser. Check available storage.')}}
 function resetToOriginal(){if(!storageKey)return;try{localStorage.setItem(storageKey+':last-reset',JSON.stringify(value));localStorage.setItem(storageKey,JSON.stringify(initial));setValue(initial);setSaved(true);setCanUndo(true);setConfirmReset(false);setNotice('Original defaults restored for this network. Your previous settings are available with Undo last reset.')}catch{setNotice('Reset could not be saved in this browser.')}}
 function undoReset(){if(!storageKey)return;const previous=readStored(storageKey+':last-reset');if(!previous){setNotice('There is no previous reset to undo for this network.');return}const restored={...initial,...previous};try{localStorage.setItem(storageKey,JSON.stringify(restored));localStorage.removeItem(storageKey+':last-reset');setValue(restored);setCanUndo(false);setSaved(true);setNotice('Previous settings restored for this network.')}catch{setNotice('Could not restore the previous settings.')}}
 return <section className="defaults-panel">
  <div className="defaults-heading"><div><span className="eyebrow">WORKSPACE CONFIGURATION</span><h2>Default security settings</h2><p>Starting policies for the selected router profile. Each saved modem/router profile has separate defaults.</p></div><span className="safe-default"><ShieldCheck size={15}/> Safe defaults</span></div>
  <div className="defaults-warning"><LockKeyhole size={16}/><span>{loading?'Identifying the current network…':'Settings are stored only in this browser and scoped to the selected router profile plus a one-way fingerprint of the current public IP. They are RouterGuard application policies only: they do not change modem/router configuration. Select a router profile before editing defaults.'}</span></div>
  <div className="defaults-group"><h3>Connection & change safety</h3>
   <label className="setting-row"><span><b>Read-only mode by default</b><small>Do not apply router changes until the owner explicitly enables control.</small></span><input type="checkbox" checked={value.readOnly} disabled={loading||!storageKey} onChange={e=>update('readOnly',e.target.checked)}/></label>
   <label className="setting-row"><span><b>Require confirmation for every change</b><small>Ask the owner before applying a block, firewall or access change.</small></span><input type="checkbox" checked={value.confirmChanges} disabled={loading||!storageKey} onChange={e=>update('confirmChanges',e.target.checked)}/></label>
   <label className="setting-row"><span><b>Notify when a new device appears</b><small>Show an alert when a new device is discovered by a supported adapter.</small></span><input type="checkbox" checked={value.notifyNewDevice} disabled={loading||!storageKey} onChange={e=>update('notifyNewDevice',e.target.checked)}/></label>
  </div>
  <div className="defaults-group"><h3>Guest & usage defaults</h3>
   <label className="setting-row"><span><b>Guest access enabled by default</b><small>Off is recommended until the owner creates a guest policy.</small></span><input type="checkbox" checked={value.guestAccess} disabled={loading||!storageKey} onChange={e=>update('guestAccess',e.target.checked)}/></label>
   <label className="setting-row"><span><b>Default device data allowance</b><small>Starter quota for a new managed device (Advanced feature).</small></span><select value={value.defaultQuota} disabled={loading||!storageKey} onChange={e=>update('defaultQuota',e.target.value)}><option>1 GB</option><option>5 GB</option><option>10 GB</option><option>25 GB</option><option>Unlimited</option></select></label>
   <label className="setting-row"><span><b>Default access expiry</b><small>Starter expiry for a guest or temporary device (Advanced feature).</small></span><select value={value.defaultExpiry} disabled={loading||!storageKey} onChange={e=>update('defaultExpiry',e.target.value)}><option>1 day</option><option>7 days</option><option>30 days</option><option>Never</option></select></label>
   <label className="setting-row"><span><b>When a data quota is reached</b><small>Preferred action if the connected gateway supports enforcement.</small></span><select value={value.quotaAction} disabled={loading||!storageKey} onChange={e=>update('quotaAction',e.target.value as Defaults['quotaAction'])}><option value="suspend">Suspend internet access</option><option value="notify">Notify owner only</option></select></label>
  </div>
  <div className="defaults-actions"><button className="save-defaults" disabled={loading||!storageKey} onClick={save}><Save size={15}/> Save defaults</button><button className="reset-defaults" disabled={loading||!storageKey} onClick={()=>setConfirmReset(true)}><RotateCcw size={15}/> Reset to original</button><button className="undo-defaults" onClick={undoReset} disabled={loading||!storageKey||!canUndo}><History size={15}/> Undo last reset</button>{saved&&<span className="saved-state"><Check size={14}/> Saved for this network</span>}</div>
  {notice&&<p className="reset-notice" role="status">{notice}</p>}
  {confirmReset&&<div className="reset-confirm"><div><b>Restore original defaults for this network?</b><p>Your current settings will be saved as a one-step backup, so you can undo this reset.</p></div><button onClick={()=>setConfirmReset(false)}>Cancel</button><button className="confirm-reset-button" onClick={resetToOriginal}>Confirm reset</button></div>}
 </section>
}
