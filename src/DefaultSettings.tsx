import {useState} from 'react';
import {Check,History,LockKeyhole,RotateCcw,Save,ShieldCheck} from 'lucide-react';
type Defaults={readOnly:boolean;confirmChanges:boolean;notifyNewDevice:boolean;guestAccess:boolean;quotaAction:'suspend'|'notify';defaultQuota:string;defaultExpiry:string};
const initial:Defaults={readOnly:true,confirmChanges:true,notifyNewDevice:true,guestAccess:false,quotaAction:'suspend',defaultQuota:'5 GB',defaultExpiry:'30 days'};
const STORAGE_KEY='routerguard-defaults-v1';
const BACKUP_KEY='routerguard-defaults-last-reset-v1';
function readStored(key:string):Partial<Defaults>|null{try{const raw=localStorage.getItem(key);return raw?JSON.parse(raw):null}catch{return null}}
function loadDefaults():Defaults{return {...initial,...(readStored(STORAGE_KEY)??{})}}
export default function DefaultSettings(){
 const [value,setValue]=useState<Defaults>(loadDefaults);const [saved,setSaved]=useState(false);const [confirmReset,setConfirmReset]=useState(false);const [canUndo,setCanUndo]=useState(()=>!!readStored(BACKUP_KEY));const [notice,setNotice]=useState('');
 function update<K extends keyof Defaults>(key:K,next:Defaults[K]){setValue(v=>({...v,[key]:next}));setSaved(false);setNotice('')}
 function save(){try{localStorage.setItem(STORAGE_KEY,JSON.stringify(value));setSaved(true);setNotice('')}catch{setNotice('Could not save in this browser. Check available storage.')}}
 function resetToOriginal(){try{localStorage.setItem(BACKUP_KEY,JSON.stringify(value));localStorage.setItem(STORAGE_KEY,JSON.stringify(initial));setValue(initial);setSaved(true);setCanUndo(true);setConfirmReset(false);setNotice('Original defaults restored. Your previous settings are available with Undo last reset.')}catch{setNotice('Reset could not be saved in this browser.')}}
 function undoReset(){const previous=readStored(BACKUP_KEY);if(!previous){setNotice('There is no previous reset to undo.');return}const restored={...initial,...previous};try{localStorage.setItem(STORAGE_KEY,JSON.stringify(restored));localStorage.removeItem(BACKUP_KEY);setValue(restored);setCanUndo(false);setSaved(true);setNotice('Previous settings restored.')}catch{setNotice('Could not restore the previous settings.')}}
 return <section className="defaults-panel">
  <div className="defaults-heading"><div><span className="eyebrow">WORKSPACE CONFIGURATION</span><h2>Default security settings</h2><p>Starting policies for a newly connected network. The owner can customize them later.</p></div><span className="safe-default"><ShieldCheck size={15}/> Safe defaults</span></div>
  <div className="defaults-warning"><LockKeyhole size={16}/><span>These preferences are saved in this browser for the current prototype. They do not yet enforce router rules; enforcement will be added with verified gateway adapters and account storage.</span></div>
  <div className="defaults-group"><h3>Connection & change safety</h3>
   <label className="setting-row"><span><b>Read-only mode by default</b><small>Do not apply router changes until the owner explicitly enables control.</small></span><input type="checkbox" checked={value.readOnly} onChange={e=>update('readOnly',e.target.checked)}/></label>
   <label className="setting-row"><span><b>Require confirmation for every change</b><small>Ask the owner before applying a block, firewall or access change.</small></span><input type="checkbox" checked={value.confirmChanges} onChange={e=>update('confirmChanges',e.target.checked)}/></label>
   <label className="setting-row"><span><b>Notify when a new device appears</b><small>Show an alert when a new device is discovered by a supported adapter.</small></span><input type="checkbox" checked={value.notifyNewDevice} onChange={e=>update('notifyNewDevice',e.target.checked)}/></label>
  </div>
  <div className="defaults-group"><h3>Guest & usage defaults</h3>
   <label className="setting-row"><span><b>Guest access enabled by default</b><small>Off is recommended until the owner creates a guest policy.</small></span><input type="checkbox" checked={value.guestAccess} onChange={e=>update('guestAccess',e.target.checked)}/></label>
   <label className="setting-row"><span><b>Default device data allowance</b><small>Starter quota for a new managed device (Advanced feature).</small></span><select value={value.defaultQuota} onChange={e=>update('defaultQuota',e.target.value)}><option>1 GB</option><option>5 GB</option><option>10 GB</option><option>25 GB</option><option>Unlimited</option></select></label>
   <label className="setting-row"><span><b>Default access expiry</b><small>Starter expiry for a guest or temporary device (Advanced feature).</small></span><select value={value.defaultExpiry} onChange={e=>update('defaultExpiry',e.target.value)}><option>1 day</option><option>7 days</option><option>30 days</option><option>Never</option></select></label>
   <label className="setting-row"><span><b>When a data quota is reached</b><small>Preferred action if the connected gateway supports enforcement.</small></span><select value={value.quotaAction} onChange={e=>update('quotaAction',e.target.value as Defaults['quotaAction'])}><option value="suspend">Suspend internet access</option><option value="notify">Notify owner only</option></select></label>
  </div>
  <div className="defaults-actions"><button className="save-defaults" onClick={save}><Save size={15}/> Save defaults</button><button className="reset-defaults" onClick={()=>setConfirmReset(true)}><RotateCcw size={15}/> Reset to original</button><button className="undo-defaults" onClick={undoReset} disabled={!canUndo}><History size={15}/> Undo last reset</button>{saved&&<span className="saved-state"><Check size={14}/> Saved in this browser</span>}</div>
  {notice&&<p className="reset-notice" role="status">{notice}</p>}
  {confirmReset&&<div className="reset-confirm"><div><b>Restore original defaults?</b><p>Your current settings will be saved as a one-step backup, so you can undo this reset.</p></div><button onClick={()=>setConfirmReset(false)}>Cancel</button><button className="confirm-reset-button" onClick={resetToOriginal}>Confirm reset</button></div>}
 </section>
}
