import {useState} from 'react';
import {Activity,DownloadCloud,Eye,LockKeyhole,RefreshCw,ShieldCheck} from 'lucide-react';

const CURRENT_VERSION='0.1.0';
type Release={tag_name?:string;name?:string;body?:string;published_at?:string};
export default function AboutPage(){
 const [checking,setChecking]=useState(false);
 const [message,setMessage]=useState('Select refresh to check the latest published release.');
 const [latestVersion,setLatestVersion]=useState('');
 const [releaseName,setReleaseName]=useState('');
 const [releaseNotes,setReleaseNotes]=useState('');
 const [publishedAt,setPublishedAt]=useState('');
 async function checkUpdates(){
  setChecking(true);setMessage('Checking published releases…');setLatestVersion('');setReleaseName('');setReleaseNotes('');setPublishedAt('');
  try{
   const response=await fetch('https://api.github.com/repos/cypherxsamii/RouterGuard/releases/latest',{headers:{Accept:'application/vnd.github+json'}});
   if(response.status===404){setMessage('No release notes have been published yet.');return;}
   if(!response.ok)throw new Error('GitHub update service is temporarily unavailable.');
   const release=await response.json() as Release;
   const latest=(release.tag_name||'').replace(/^v/i,'');
   if(!latest)throw new Error('Latest release version could not be read.');
   setLatestVersion(release.tag_name||latest);
   setReleaseName(release.name||release.tag_name||'Latest release');
   setReleaseNotes((release.body||'Release notes have not been added yet.').trim());
   setPublishedAt(release.published_at||'');
   setMessage(latest===CURRENT_VERSION?'You are using the latest published version.':'A newer published release is available.');
  }catch(error){setMessage(error instanceof Error?error.message:'Could not check updates. Please try again later.');}
  finally{setChecking(false);}
 }
 return <div className="about-page">
  <section className="panel about-hero"><div className="about-mark"><ShieldCheck size={25}/></div><span className="eyebrow">ABOUT ROUTERGUARD</span><h2>Smart Network Monitoring &amp; Router Security</h2><p>RouterGuard helps you understand your network, monitor compatible devices and improve router security—with transparent compatibility checks and privacy-first defaults.</p><div className="about-version">Current dashboard version <b>{CURRENT_VERSION}</b></div></section>
  <section className="panel about-update"><div className="about-section-title"><div><span className="eyebrow">SOFTWARE UPDATES</span><h2>Update Center</h2></div><DownloadCloud size={22}/></div><div className="about-update-actions"><button className="save-defaults" onClick={checkUpdates} disabled={checking}><RefreshCw size={14} className={checking?'about-spin':''}/>{checking?'Checking…':'Refresh releases'}</button></div><p className="about-update-status" role="status">{message}</p>{latestVersion&&<div className="about-release-details"><div className="about-release-heading"><div><span className="eyebrow">LATEST PUBLISHED RELEASE</span><h3>{releaseName}</h3></div><b className="about-release-version">{latestVersion}</b></div>{publishedAt&&<p className="about-release-date">Published {new Date(publishedAt).toLocaleDateString()}</p>}<h4>What’s new</h4><pre className="about-release-notes">{releaseNotes}</pre></div>}</section>
  <section className="panel about-principles"><span className="eyebrow">OUR APPROACH</span><h2>Built around trust and transparency</h2><div className="about-principle-grid"><article><LockKeyhole size={19}/><b>Privacy first</b><p>Network information should remain under the network owner's control. RouterGuard is designed around local-first operation and minimal data collection.</p></article><article><ShieldCheck size={19}/><b>Security with consent</b><p>Read-only by default. Sensitive changes should require clear owner approval, with safeguards and rollback planning wherever supported.</p></article><article><Eye size={19}/><b>Honest visibility</b><p>Capabilities depend on router model, firmware, permissions and network setup. We aim to distinguish verified information from estimates and unavailable features.</p></article><article><Activity size={19}/><b>Practical monitoring</b><p>Our goal is to bring device awareness, network health context and useful security insights into one understandable workspace.</p></article></div></section>
  <section className="panel about-roadmap"><span className="eyebrow">PRODUCT DIRECTION</span><h2>Where RouterGuard is heading</h2><p>RouterGuard is under active development. The current release is an early foundation: some screens are previews, and live router integrations are still being built and validated. Our roadmap is to expand verified router compatibility, improve device inventory and monitoring, and add carefully controlled security and administration tools.</p><p>We will not claim a feature is available until it has been implemented and tested against the relevant router and firmware.</p></section>
  <p className="about-legal">RouterGuard is an independent software project. Product capabilities and availability may change as development and compatibility testing progress.</p>
 </div>;
}
