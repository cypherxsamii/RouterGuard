import {useState} from 'react';
import {FileSearch,ShieldAlert} from 'lucide-react';
import {inspectHuaweiConfigFile} from './huaweiConfigDiagnostic.mjs';

type Diagnostic={cwmp:string;periodicInform:string;periodicInformIntervalSeconds:number|null;acsUrlConfigured:boolean;acsUsernameConfigured:boolean;acsPasswordConfigured:boolean;connectionRequestUrlConfigured:boolean;connectionRequestCredentialsConfigured:boolean;stun:string;connectionReady:boolean;warnings:string[]};

export default function HuaweiConfigPreflight(){
 const [busy,setBusy]=useState(false);
 const [result,setResult]=useState<Diagnostic|null>(null);
 const [error,setError]=useState('');
 async function inspect(file?:File){
  if(!file)return;
  setBusy(true);setResult(null);setError('');
  try{const report=await inspectHuaweiConfigFile(file);setResult(report);}
  catch(e){setError(e instanceof Error?e.message:'Could not inspect this configuration file.');}
  finally{setBusy(false);}
 }
 const row={display:'flex',justifyContent:'space-between',gap:12,fontSize:13,padding:'6px 0',borderBottom:'1px solid var(--border,rgba(148,163,184,.2))'};
 return <section style={{display:'grid',gap:9,padding:12,border:'1px solid var(--border,#64748b)',borderRadius:9}} aria-live="polite">
  <div style={{display:'flex',alignItems:'center',gap:7}}><FileSearch size={17}/><b>Huawei configuration backup · local inspection</b></div>
  <p style={{margin:0,fontSize:12}}>Select the saved <code>hw_ctree.xml</code> file. This is not a router connection, restore, or firmware update. RouterGuard checks backup fields locally in this browser; the file and its secrets are never uploaded or saved.</p>
  <label className="outline" style={{display:'inline-flex',alignItems:'center',justifyContent:'center',gap:7,padding:9,borderRadius:7,cursor:'pointer',width:'fit-content'}}>
   <FileSearch size={15}/>{busy?'Inspecting locally…':'Choose Huawei XML backup'}
   <input type="file" accept=".xml,text/xml,application/xml" disabled={busy} hidden onChange={e=>{const file=e.target.files?.[0];e.target.value='';void inspect(file)}}/>
  </label>
  {error&&<p role="alert" style={{margin:0,fontSize:12}}>{error}</p>}
  {result&&<>
   <div style={row}><b>CWMP / TR-069</b><strong>{result.cwmp}</strong></div>
   <div style={row}><b>Periodic Inform</b><strong>{result.periodicInform}</strong></div>
   <div style={row}><b>Inform interval</b><strong>{result.periodicInformIntervalSeconds===null?'Not detected':result.periodicInformIntervalSeconds.toLocaleString()+' seconds'}</strong></div>
   <div style={row}><b>Live ACS connection</b><strong>Not checked by backup inspection</strong></div>
   <div style={row}><b>ACS URL</b><strong>{result.acsUrlConfigured?'Already configured (value hidden)':'Not configured'}</strong></div>
   <div style={row}><b>ACS login fields</b><strong>{result.acsUsernameConfigured&&result.acsPasswordConfigured?'Both present':result.acsUsernameConfigured?'Username only':result.acsPasswordConfigured?'Password only':'Blank'}</strong></div>
   <div style={row}><b>Connection Request URL</b><strong>{result.connectionRequestUrlConfigured?'Configured (value hidden)':'Not configured'}</strong></div>
   <div style={row}><b>Connection Request credentials</b><strong>{result.connectionRequestCredentialsConfigured?'Both present':'Not both present'}</strong></div>
   <div style={row}><b>STUN</b><strong>{result.stun}</strong></div>
   <div style={{display:'grid',gap:5,padding:9,borderRadius:7,background:'var(--surface-2,rgba(148,163,184,.08))'}}>
    <b style={{fontSize:12}}><ShieldAlert size={14} style={{verticalAlign:'middle'}}/> Backup preflight: {result.connectionReady?'Required CWMP fields detected; live connection not verified':'Required CWMP fields missing or unverified'}</b>
    {result.warnings.map((warning,index)=><small key={index}>{warning}</small>)}
   </div>
   <div role="note" style={{display:'grid',gap:5,padding:10,border:'1px solid var(--border,#64748b)',borderRadius:8,fontSize:12}}>
    <b>Recommended next step</b>
    {result.cwmp!=='enabled'
     ? <><strong>Stop before changing router settings.</strong><span>This backup does not confirm CWMP is enabled. Ask the ISP or router administrator whether customer-managed TR-069 is permitted. Do not enable CWMP or replace a provider-managed ACS address without explicit authorization.</span></>
     : !result.acsUrlConfigured
      ? <><strong>The ACS address is missing from this backup.</strong><span>Do not enter a new ACS address until you have confirmed the field is customer-controlled, the ISP permits the change, and you have a tested backup restore path.</span></>
      : result.periodicInform!=='enabled'
       ? <><strong>Periodic Inform is not enabled in this backup.</strong><span>Confirm with the ISP or authorized administrator whether the router is allowed to initiate scheduled ACS contact before changing this setting.</span></>
       : !result.connectionRequestCredentialsConfigured
        ? <><strong>Connection Request credentials are not both present in this backup.</strong><span>Some router firmware requires these separate ACS-to-router callback credentials before it will accept the settings. RouterGuard does not currently provide that callback or those credentials. Do not invent values or reuse ACS login credentials. Ask the ISP or router administrator whether these fields are optional on this exact firmware; if they are required, stop and leave the settings unchanged.</span></>
        : <><strong>Backup indicators are present, but live connectivity is unverified.</strong><span>Continue only with an authorized physical test and verify HTTPS, authentication, exact router identity, and a working rollback plan.</span></>}
    <span>Before any change, preserve the original backup privately and confirm that internet, voice, TV, firmware updates and ISP remote support will not be disrupted. If rollback or service impact is unclear, stop.</span>
   </div>
  </>}
 </section>;
}
