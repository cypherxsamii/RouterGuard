import type {Adapter,RouterIdentity,Capability} from '../types';

const huaweiHg8546m:Adapter={
  id:'huawei-hg8546m',
  label:'Huawei HG8546M',
  matches:r=>/huawei/i.test(r.manufacturer)&&/hg8546m/i.test(r.model),
  assess:()=>[
    {id:'status',label:'Router status',level:'basic',state:'requires_setup',reason:'A safe read-only local interface must be identified and tested on the exact firmware.'},
    {id:'clients',label:'Connected devices',level:'basic',state:'unknown',reason:'Not verified on the exact hardware revision and firmware.'},
    {id:'counters',label:'Traffic counters',level:'basic',state:'unknown',reason:'A supported local API or read-only counter source must be confirmed.'},
    {id:'dns',label:'DNS visibility',level:'advanced',state:'requires_setup',reason:'Requires a verified DNS log or local resolver integration.'},
    {id:'controls',label:'Device restrictions',level:'advanced',state:'unknown',reason:'No write action is enabled until a safe firmware-specific API is verified.'},
    {id:'pcap',label:'Packet capture',level:'gateway',state:'unsupported',reason:'The router web interface alone is not a verified packet-capture source.'}
  ]
};

const generic:Adapter={
  id:'generic',
  label:'Generic router',
  matches:()=>true,
  assess:()=>[
    {id:'status',label:'Router status',level:'basic',state:'unknown',reason:'A supported management protocol must be identified.'},
    {id:'clients',label:'Connected devices',level:'basic',state:'unknown',reason:'Requires a verified router API, SNMP or local discovery.'},
    {id:'counters',label:'Traffic counters',level:'basic',state:'unknown',reason:'No traffic source configured.'},
    {id:'dns',label:'DNS visibility',level:'advanced',state:'requires_setup',reason:'Requires DNS logs or local resolver.'},
    {id:'controls',label:'Device restrictions',level:'advanced',state:'unknown',reason:'Requires verified owner-approved control interface.'},
    {id:'pcap',label:'Packet capture',level:'gateway',state:'unknown',reason:'Requires a local capture point and permissions.'}
  ]
};

const registry=[huaweiHg8546m,generic];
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
