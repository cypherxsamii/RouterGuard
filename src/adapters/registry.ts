import type {Adapter,RouterIdentity,Capability} from '../types';
const huawei:Adapter={id:'huawei-ont',label:'Huawei GPON/ONT',matches:r=>/huawei/i.test(r.manufacturer)&&/(hg|ont|gpon)/i.test(r.model),assess:()=>[
{id:'status',label:'Router status',level:'basic',state:'requires_setup',reason:'Needs a verified read-only local management integration.'},
{id:'clients',label:'Connected devices',level:'basic',state:'unknown',reason:'Not verified on this exact firmware.'},
{id:'counters',label:'Traffic counters',level:'basic',state:'unknown',reason:'SNMP or a supported API must be confirmed.'},
{id:'dns',label:'DNS visibility',level:'advanced',state:'requires_setup',reason:'Requires DNS logs or a local resolver integration.'},
{id:'controls',label:'Device restrictions',level:'advanced',state:'unsupported',reason:'No verified control API is implemented for this model/firmware.'},
{id:'pcap',label:'Packet capture',level:'gateway',state:'unsupported',reason:'The ONT web interface alone does not provide gateway packet capture.'}
]};
const generic:Adapter={id:'generic',label:'Generic router',matches:()=>true,assess:()=>[
{id:'status',label:'Router status',level:'basic',state:'unknown',reason:'A supported management protocol must be identified.'},
{id:'clients',label:'Connected devices',level:'basic',state:'unknown',reason:'Requires a verified router API, SNMP or local discovery.'},
{id:'counters',label:'Traffic counters',level:'basic',state:'unknown',reason:'No traffic source configured.'},
{id:'dns',label:'DNS visibility',level:'advanced',state:'requires_setup',reason:'Requires DNS logs or local resolver.'},
{id:'controls',label:'Device restrictions',level:'advanced',state:'unknown',reason:'Requires verified owner-approved control interface.'},
{id:'pcap',label:'Packet capture',level:'gateway',state:'unknown',reason:'Requires a local capture point and permissions.'}
]};
const registry=[huawei,generic];export function assessCapabilities(r:RouterIdentity):Capability[]{return(registry.find(a=>a.matches(r))??generic).assess(r)}