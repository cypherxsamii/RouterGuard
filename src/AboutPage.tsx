import {useState} from 'react';
import {DownloadCloud,ExternalLink,Mail,MapPin,Phone,RefreshCw,ShieldCheck} from 'lucide-react';

const CURRENT_VERSION='0.1.0';
const RELEASES_URL='https://github.com/cypherxsamii/RouterGuard/releases';
type Release={tag_name?:string;html_url?:string;name?:string};

export default function AboutPage(){
 const [checking,setChecking]=useState(false);
 const [message,setMessage]=useState('Check GitHub Releases for published updates.');
 const [releaseUrl,setReleaseUrl]=useState(RELEASES_URL);
 async function checkUpdates(){
  setChecking(true);setMessage('Checking published releases…');setReleaseUrl(RELEASES_URL);
  try{
   const response=await fetch('https://api.github.com/repos/cypherxsamii/RouterGuard/releases/latest',{headers:{Accept:'application/vnd.github+json'}});
   if(response.status===404){setMessage('No published release is available yet. The hosted dashboard updates automatically after a successful Cloudflare Pages deployment from main.');return;}
   if(!response.ok)throw new Error('GitHub update service is temporarily unavailable.');
   const release=await response.json() as Release;
   const latest=(release.tag_name||'').replace(/^v/i,'');
   if(!latest)throw new Error('Latest release version could not be read.');
   setReleaseUrl(release.html_url||RELEASES_URL);
   setMessage(latest===CURRENT_VERSION?('You are using the latest published version ('+CURRENT_VERSION+').'):('New release '+(release.tag_name||latest)+' is available. Open release notes to review the update.'));
  }catch(error){setMessage(error instanceof Error?error.message:'Could not check updates. Please try again later.');}
  finally{setChecking(false);}
 }
 return <div className="about-page">
  <section className="panel about-hero"><div className="about-mark"><ShieldCheck size={25}/></div><span className="eyebrow">ABOUT ROUTERGUARD</span><h2>Smart Network Monitoring &amp; Router Security</h2><p>RouterGuard helps you understand your network, monitor compatible devices and improve router security—with transparent compatibility checks and privacy-first defaults.</p><div className="about-version">Current dashboard version <b>{CURRENT_VERSION}</b></div></section>
  <section className="panel about-update"><div className="about-section-title"><div><span className="eyebrow">SOFTWARE UPDATES</span><h2>Update Center</h2></div><DownloadCloud size={22}/></div><p>The hosted web dashboard is delivered through Cloudflare Pages and updates automatically after a successful deployment from the main branch. Check GitHub for published release notes and version announcements.</p><div className="about-update-actions"><button className="save-defaults" onClick={checkUpdates} disabled={checking}><RefreshCw size={14} className={checking?'about-spin':''}/>{checking?'Checking…':'Check for updates'}</button><a className="contact-plan" href={releaseUrl} target="_blank" rel="noreferrer">View releases <ExternalLink size={13}/></a></div><p className="about-update-status" role="status">{message}</p><small>Windows local-agent auto-updating is not enabled yet. It will require signed releases and a secure installer before updates can be installed safely.</small></section>
  <section className="panel about-contact"><span className="eyebrow">GET IN TOUCH</span><h2>Contact &amp; Support</h2><div className="about-contact-row"><Mail size={17}/><div><small>Support email</small><a href="mailto:routerguard.official@gmail.com">routerguard.official@gmail.com</a></div></div><div className="about-contact-row"><Phone size={17}/><div><small>Phone</small><a href="tel:+923393817860">+92 339 3817860</a></div></div><div className="about-contact-row"><MapPin size={17}/><div><small>Address</small><span>Muzaffar Colony, Street 18, Samanabad, Faisalabad, Pakistan</span></div></div></section>
  <p className="about-legal">RouterGuard reports capabilities only when they are verified for the router model, firmware and available permissions. Some features require compatible gateway hardware or integrations.</p>
 </div>;
}
