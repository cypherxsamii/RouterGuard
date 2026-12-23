export function isValidRouterPort(value:string):boolean {
  return value===''||(/^(?:[1-9][0-9]{0,4})$/.test(value)&&Number(value)<=65535);
}

export function buildRouterManagementUrl(gateway:string,protocol:string,port:string,managementUrl:string):string|null {
  if(!/^(?:10|192\.168|172\.(?:1[6-9]|2[0-9]|3[01]))/.test(gateway))return null;
  const octets=gateway.split('.');
  if(octets.length!==4||!octets.every(part=>/^(?:0|[1-9][0-9]{0,2})$/.test(part)&&Number(part)<=255))return null;
  if(!isValidRouterPort(port))return null;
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
