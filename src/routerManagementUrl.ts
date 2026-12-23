export function isValidRouterPort(value:string):boolean {
  return typeof value==='string'&&(value===''||(/^(?:[1-9][0-9]{0,4})$/.test(value)&&Number(value)<=65535));
}

function isPrivateGateway(value:string):boolean {
  if(typeof value!=='string'||value.length===0||value!==value.trim())return false;
  const parts=value.split('.');
  if(parts.length!==4||!parts.every(part=>/^(0|[1-9][0-9]{0,2})$/.test(part)&&Number(part)<=255))return false;
  return parts[0]==='10'||
    (parts[0]==='192'&&parts[1]==='168')||
    (parts[0]==='172'&&Number(parts[1])>=16&&Number(parts[1])<=31);
}

export function buildRouterManagementUrl(gateway:string,protocol:string,port:string,managementUrl:string):string|null {
  if(!isPrivateGateway(gateway)||!isValidRouterPort(port)||typeof managementUrl!=='string')return null;
  if(protocol!=='auto'&&protocol!=='http'&&protocol!=='https')return null;
  const scheme=protocol==='https'?'https':'http';
  const base=scheme+'://'+gateway+(port?':'+port:'')+'/';
  try {
    const candidate=new URL(managementUrl.trim()||'/',base);
    if((candidate.protocol!=='http:'&&candidate.protocol!=='https:')||
      candidate.hostname!==gateway||candidate.username||candidate.password||candidate.hash) return null;
    if(port&&candidate.port&&candidate.port!==String(Number(port)))return null;
    return candidate.toString();
  } catch {
    return null;
  }
}
