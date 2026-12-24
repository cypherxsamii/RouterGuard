function isPrivateGateway(value:string):boolean {
  if(typeof value!=='string'||value.length===0||value!==value.trim())return false;
  const parts=value.split('.');
  if(parts.length===4&&parts.every(part=>/^(0|[1-9][0-9]{0,2})$/.test(part)&&Number(part)<=255)){
    return parts[0]==='10'||
      (parts[0]==='192'&&parts[1]==='168')||
      (parts[0]==='172'&&Number(parts[1])>=16&&Number(parts[1])<=31);
  }
  if(!value.includes(':')||value.includes('%')||!/^[0-9a-f:]+$/i.test(value))return false;
  try{
    const hostname=new URL('http://['+value+']/').hostname.toLowerCase();
    const address=hostname.startsWith('[')&&hostname.endsWith(']')?hostname.slice(1,-1):'';
    return address.startsWith('fc')||address.startsWith('fd');
  }catch{
    return false;
  }
}

export function isValidRouterPort(value:string):boolean {
  return typeof value==='string'&&(value===''||(/^(?:[1-9][0-9]{0,4})$/.test(value)&&Number(value)<=65535));
}

export function buildRouterManagementUrl(gateway:string,protocol:string,port:string,managementUrl:string):string|null {
  if(!isPrivateGateway(gateway)||!isValidRouterPort(port)||typeof managementUrl!=='string')return null;
  if(protocol!=='auto'&&protocol!=='http'&&protocol!=='https')return null;
  const scheme=protocol==='https'?'https':'http';
  let host=gateway;
  if(gateway.includes(':')){
    try{host=new URL('http://['+gateway+']/').hostname;}catch{return null;}
  }
  const base=scheme+'://'+host+(port?':'+port:'')+'/';
  try {
    const candidate=new URL(managementUrl.trim()||'/',base);
    if((candidate.protocol!=='http:'&&candidate.protocol!=='https:')||
      candidate.hostname.toLowerCase()!==host.toLowerCase()||candidate.username||candidate.password||candidate.hash) return null;
    if(port&&candidate.port&&candidate.port!==String(Number(port)))return null;
    return candidate.toString();
  } catch {
    return null;
  }
}
