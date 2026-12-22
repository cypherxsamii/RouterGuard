import type {Adapter,RouterIdentity,Capability} from '../types';

const normalize = (value:string) => value.normalize('NFKC').trim().toLowerCase().replace(/[®™]/g,'').replace(/[^a-z0-9]+/g,'');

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
  matches:r=>normalize(r.manufacturer).includes('huawei') && normalize(r.model).includes('hg8546m'),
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
  {id:'openwrt',label:'OpenWrt',matches:r=>normalize(r.manufacturer).includes('openwrt')||normalize(r.model).includes('openwrt'),assess:()=>unknownCapabilities('OpenWrt identity was supplied, but the exact release, enabled services and authenticated API have not been verified.')},
  {id:'mikrotik-routeros',label:'MikroTik RouterOS',matches:r=>normalize(r.manufacturer).includes('mikrotik')||normalize(r.model).includes('routeros'),assess:()=>unknownCapabilities('MikroTik identity was supplied, but RouterOS version, enabled API services and permissions have not been verified.')},
  {id:'opnsense',label:'OPNsense',matches:r=>normalize(r.manufacturer).includes('opnsense')||normalize(r.model).includes('opnsense'),assess:()=>unknownCapabilities('OPNsense identity was supplied, but version, API plugin/configuration and permissions have not been verified.')},
  {id:'tp-link',label:'TP-Link',matches:r=>normalize(r.manufacturer).includes('tplink'),assess:()=>unknownCapabilities('TP-Link model and firmware-specific management interfaces must be verified before enabling capabilities.')},
  {id:'zte',label:'ZTE',matches:r=>normalize(r.manufacturer).includes('zte'),assess:()=>unknownCapabilities('ZTE model, ISP-customized firmware and authorized management interface must be verified.')},
  {id:'asus',label:'ASUS',matches:r=>normalize(r.manufacturer).includes('asus'),assess:()=>unknownCapabilities('ASUS model, firmware family and authenticated management interface must be verified.')},
  {id:'netgear',label:'NETGEAR',matches:r=>normalize(r.manufacturer).includes('netgear'),assess:()=>unknownCapabilities('NETGEAR model and firmware-specific management interface must be verified.')},
  {id:'d-link',label:'D-Link',matches:r=>normalize(r.manufacturer).includes('dlink'),assess:()=>unknownCapabilities('D-Link model and firmware-specific management interface must be verified.')},
  {id:'tenda',label:'Tenda',matches:r=>normalize(r.manufacturer).includes('tenda'),assess:()=>unknownCapabilities('Tenda model and firmware-specific management interface must be verified.')},
  {id:'mercusys',label:'Mercusys',matches:r=>normalize(r.manufacturer).includes('mercusys'),assess:()=>unknownCapabilities('Mercusys model and firmware-specific management interface must be verified.')}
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
