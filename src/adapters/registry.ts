import type {Adapter,RouterIdentity,Capability} from '../types';

const tokens = (value:string) => value.normalize('NFKD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase().replace(/[®™]/g,'').match(/[a-z0-9]+/g) ?? [];
const hasBrand = (value:string, brand:string) => {
  const haystack=tokens(value);
  const needle=tokens(brand);
  return needle.length>0 && haystack.some((_,index)=>needle.every((token,offset)=>haystack[index+offset]===token));
};

const unknownCapabilities = (reason:string):Capability[] => [
  {id:'status',label:'Router status',level:'basic',state:'unknown',reason},
  {id:'clients',label:'Connected devices',level:'basic',state:'unknown',reason},
  {id:'counters',label:'Traffic counters',level:'basic',state:'unknown',reason},
  {id:'dns',label:'DNS visibility',level:'advanced',state:'unknown',reason},
  {id:'controls',label:'Network access controls',level:'advanced',state:'unknown',reason},
  {id:'pcap',label:'Packet capture',level:'gateway',state:'unknown',reason}
];

const huaweiHg8546m:Adapter={
  id:'huawei-hg8546m',
  label:'Huawei HG8546M',
  matches:r=>hasBrand(r.manufacturer,'Huawei')&&hasBrand(r.model,'HG8546M'),
  assess:()=>[
    {id:'status',label:'Router status',level:'basic',state:'requires_setup',reason:'A safe read-only local interface must be identified and tested on the exact firmware.'},
    {id:'clients',label:'Connected devices',level:'basic',state:'unknown',reason:'Not verified on the exact hardware revision and firmware.'},
    {id:'counters',label:'Traffic counters',level:'basic',state:'unknown',reason:'A supported local API or read-only counter source must be confirmed.'},
    {id:'dns',label:'DNS visibility',level:'advanced',state:'requires_setup',reason:'Requires a verified DNS log or local resolver integration.'},
    {id:'controls',label:'Network access controls',level:'advanced',state:'unknown',reason:'No write action is enabled until a safe firmware-specific API is verified.'},
    {id:'pcap',label:'Packet capture',level:'gateway',state:'unsupported',reason:'The router web interface alone is not a verified packet-capture source.'}
  ]
};

const vendorAdapters:Adapter[] = [
  {id:'openwrt',label:'OpenWrt',matches:r=>hasBrand(r.manufacturer,'OpenWrt')||hasBrand(r.model,'OpenWrt'),assess:()=>unknownCapabilities('OpenWrt identity was supplied, but the exact release, enabled services and authenticated API have not been verified.')},
  {id:'mikrotik-routeros',label:'MikroTik RouterOS',matches:r=>hasBrand(r.manufacturer,'MikroTik')||hasBrand(r.model,'RouterOS'),assess:()=>unknownCapabilities('MikroTik identity was supplied, but RouterOS version, enabled API services and permissions have not been verified.')},
  {id:'opnsense',label:'OPNsense',matches:r=>hasBrand(r.manufacturer,'OPNsense')||hasBrand(r.model,'OPNsense'),assess:()=>unknownCapabilities('OPNsense identity was supplied, but version, API plugin/configuration and permissions have not been verified.')},
  {id:'tp-link',label:'TP-Link',matches:r=>hasBrand(r.manufacturer,'TP-Link'),assess:()=>unknownCapabilities('TP-Link model and firmware-specific management interfaces must be verified before enabling capabilities.')},
  {id:'zte',label:'ZTE',matches:r=>hasBrand(r.manufacturer,'ZTE'),assess:()=>unknownCapabilities('ZTE model, ISP-customized firmware and authorized management interface must be verified.')},
  {id:'asus',label:'ASUS',matches:r=>hasBrand(r.manufacturer,'ASUS'),assess:()=>unknownCapabilities('ASUS model, firmware family and authenticated management interface must be verified.')},
  {id:'netgear',label:'NETGEAR',matches:r=>hasBrand(r.manufacturer,'NETGEAR'),assess:()=>unknownCapabilities('NETGEAR model and firmware-specific management interface must be verified.')},
  {id:'d-link',label:'D-Link',matches:r=>hasBrand(r.manufacturer,'D-Link'),assess:()=>unknownCapabilities('D-Link model and firmware-specific management interface must be verified.')},
  {id:'tenda',label:'Tenda',matches:r=>hasBrand(r.manufacturer,'Tenda'),assess:()=>unknownCapabilities('Tenda model and firmware-specific management interface must be verified.')},
  {id:'mercusys',label:'Mercusys',matches:r=>hasBrand(r.manufacturer,'Mercusys'),assess:()=>unknownCapabilities('Mercusys model and firmware-specific management interface must be verified.')}
];

const generic:Adapter={
  id:'generic',
  label:'Generic router',
  matches:()=>true,
  assess:()=>unknownCapabilities('A supported management protocol and exact router capabilities must be identified.')
};

const registry=[huaweiHg8546m,...vendorAdapters,generic];

export function identifyAdapter(r:RouterIdentity):Pick<Adapter,'id'|'label'>{
  const adapter=registry.find(a=>a.matches(r))??generic;
  return {id:adapter.id,label:adapter.label};
}

export function assessCapabilities(r:RouterIdentity):Capability[]{
  const adapter=registry.find(a=>a.matches(r))??generic;
  const capabilities=adapter.assess(r);
  if(r.confidence==='verified')return capabilities;
  return capabilities.map(capability=>({
    ...capability,
    state:'unknown',
    reason:'Router identity is not verified. '+capability.reason
  }));
}
