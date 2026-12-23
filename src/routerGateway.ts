export function isPrivateGateway(value:string):boolean {
  if(typeof value!=='string'||value.length===0||value!==value.trim())return false;
  const parts=value.split('.');
  if(parts.length!==4)return false;
  if(!parts.every(part=>/^(0|[1-9][0-9]{0,2})$/.test(part)&&Number(part)<=255))return false;
  return parts[0]==='10'||
    (parts[0]==='192'&&parts[1]==='168')||
    (parts[0]==='172'&&Number(parts[1])>=16&&Number(parts[1])<=31);
}
