import {useEffect,useState} from 'react';
import {CheckCircle2,ExternalLink,RefreshCw,ShieldCheck,Sparkles} from 'lucide-react';

type Release={tag_name:string;name:string;html_url:string;body:string;published_at:string;prerelease:boolean;draft:boolean};
type Channel='stable'|'prerelease';
const CURRENT_VERSION=import.meta.env.VITE_APP_VERSION||'0.1.0';
const RELEASES_URL='https://api.github.com/repos/cypherxsamii/RouterGuard/releases?per_page=30';
const RELEASE_PAGE='https://github.com/cypherxsamii/RouterGuard/releases';

function publishedDate(value:string):string{
 const date=new Date(value);
 return Number.isFinite(date.getTime())?date.toLocaleString():'Date unavailable';
}

function parseVersion(value:string){
 const match=value.replace(/^v/,'').match(/^(\\d+)\\.(\\d+)\\.(\\d+)(?:-(alpha|beta|rc)(?:\\.(\\d+))?)?$/);
 if(!match)return null;
 return {major:Number(match[1]),minor:Number(match[2]),patch:Number(match[3]),stage:match[4]||'',stageNumber:Number(match[5]||0)};
}

function compareVersions(left:string,right:string):number|null{
 const a=parseVersion(left),b=parseVersion(right);
 if(!a||!b)return null;
 for(const key of ['major','minor','patch'] as const){if(a[key]!==b[key])return a[key]>b[key]?1:-1;}
 if(!a.stage&&!b.stage)return 0;
 if(!a.stage)return 1;
 if(!b.stage)return -1;
 const rank={alpha:0,beta:1,rc:2};
 if(rank[a.stage as keyof typeof rank]!==rank[b.stage as keyof typeof rank])return rank[a.stage as keyof typeof rank]>rank[b.stage as keyof typeof rank]?1:-1;
 return Math.sign(a.stageNumber-b.stageNumber);
}

function isNewerVersion(candidate:string,current:string):boolean{
 const comparison=compareVersions(candidate,current);
 return comparison!==null&&comparison>0;
}

function sortReleases(items:Release[]):Release[]{
 return [...items].sort((left,right)=>{
  const versionOrder=compareVersions(left.tag_name,right.tag_name);
  if(versionOrder!==null&&versionOrder!==0)return -versionOrder;
  const leftDate=Date.parse(left.published_at),rightDate=Date.parse(right.published_at);
  return (Number.isFinite(rightDate)?rightDate:0)-(Number.isFinite(leftDate)?leftDate:0);
 });
}

export default function UpdateCenter(){
 const [channel,setChannel]=useState<Channel>(()=>localStorage.getItem('routerguard-update-channel')==='prerelease'?'prerelease':'stable');
 const [releases,setReleases]=useState<Release[]>([]);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 const [checkedAt,setCheckedAt]=useState('');

 async function checkUpdates(){
  setLoading(true);setError('');
  try{
   const response=await fetch(RELEASES_URL,{headers:{accept:'application/vnd.github+json'},cache:'no-store'});
   if(!response.ok)throw new Error(response.status===403||response.status===429?'GitHub release checks are rate-limited. Open the public release page to check manually.':'Could not load GitHub releases.');
   const data=await response.json() as Release[];
   if(!Array.isArray(data))throw new Error('GitHub returned an unexpected release list.');
   setReleases(sortReleases(data.filter(item=>item&&!item.draft&&typeof item.tag_name==='string'&&parseVersion(item.tag_name)!==null&&typeof item.html_url==='string')));
   setCheckedAt(new Date().toISOString());
  }catch(e){setError(e instanceof Error?e.message:'Could not check releases.');}
  finally{setLoading(false);}
 }
 useEffect(()=>{void checkUpdates();},[]);
 const stable=releases.find(item=>!item.prerelease);
 const prerelease=releases.find(item=>item.prerelease);
 const selected=channel==='stable'?stable:prerelease;
 const currentTag='v'+CURRENT_VERSION;
 const updateAvailable=Boolean(selected&&isNewerVersion(selected.tag_name,CURRENT_VERSION));
 function changeChannel(value:Channel){setChannel(value);localStorage.setItem('routerguard-update-channel',value);}
 return <section className="panel update-center">
  <div className="paneltitle"><div><h2><Sparkles size={17}/> Update center</h2><p>Check published RouterGuard releases and choose which release channel to follow.</p></div><button type="button" className="admin-refresh" onClick={()=>void checkUpdates()} disabled={loading}><RefreshCw size={13} className={loading?'is-spinning':''}/>{loading?'Checking…':'Check for updates'}</button></div>
  <div className="update-current"><span><ShieldCheck size={15}/> Installed web build</span><b>{currentTag}</b><small>Hosted web builds update only after an approved Cloudflare Pages deployment.</small></div>
  <label className="update-channel">RELEASE CHANNEL<select aria-label="Update channel" value={channel} onChange={event=>changeChannel(event.target.value as Channel)}><option value="stable">Stable releases only</option><option value="prerelease">Pre-release (alpha / beta / release candidate)</option></select></label>
  {loading&&<p role="status">Checking the public GitHub release list…</p>}
  {error&&<div className="admin-action-error" role="alert">{error} <a href={RELEASE_PAGE} target="_blank" rel="noreferrer">Open releases</a></div>}
  {!loading&&!error&&<div className="update-selected">
   {selected?<><div className="update-selected-head"><div><span className="eyebrow">{channel==='stable'?'LATEST STABLE RELEASE':'LATEST PRE-RELEASE'}</span><h3>{selected.name||selected.tag_name}</h3></div><span className={'pill '+(channel==='stable'?'available':'unknown')}>{channel==='stable'?'Stable':'Pre-release'}</span></div><b>{selected.tag_name}</b><small>Published {publishedDate(selected.published_at)}</small>{updateAvailable?<p className="update-status"><Sparkles size={14}/> A newer release is available on this channel.</p>:<p className="update-status"><CheckCircle2 size={14}/> No newer release is available on this channel.</p>}<a className="update-release-link" href={selected.html_url} target="_blank" rel="noreferrer">Read release notes <ExternalLink size={14}/></a></>:<div className="empty-router-data"><Sparkles size={22}/><b>No {channel==='stable'?'stable':'pre-release'} published yet</b><span>Choose the other channel or check again later.</span></div>}
  </div>}
  {stable&&prerelease&&<div className="update-channel-summary"><div><small>LATEST STABLE</small><b>{stable.tag_name}</b></div><div><small>LATEST PRE-RELEASE</small><b>{prerelease.tag_name}</b></div></div>}
  {checkedAt&&<small className="update-checked-at">Last checked {publishedDate(checkedAt)}</small>}
  <p className="plan-footnote">This page checks release information only. It does not install files, switch the hosted site, update router firmware or change your network. Pre-release tags are for testing and are not the latest stable release.</p>
 </section>;
}
