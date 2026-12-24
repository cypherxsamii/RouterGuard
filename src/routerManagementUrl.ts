import {isPrivateGateway} from './routerGateway';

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
