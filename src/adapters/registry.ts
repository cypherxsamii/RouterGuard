import type {Adapter,RouterIdentity,Capability} from '../types';

const tokens = (value:string) => value.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[®™]/g,'').match(/[a-z0-9]+/g) ?? [];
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

const huaweiHs8145c5:Adapter={
  id:'huawei-hs8145c5',
  label:'Huawei EchoLife HS8145C5',
  matches:r=>hasBrand(r.manufacturer,'Huawei')&&hasBrand(r.model,'HS8145C5'),
  assess:r=>unknownCapabilities('Profile-supplied hardware revision: '+(r.hardwareRevision?.trim()||'not supplied')+'; firmware: '+(r.firmware?.trim()||'not supplied')+'. Owner-reported target is hardware 180F.A with firmware V5R019C20S142. These values are not independently verified and have not passed read-only interface or protocol validation; no router controls are enabled.')
};

const huaweiHg8546m:Adapter={
  id:'huawei-hg8546m',
  label:'Huawei HG8546M',
  matches:r=>hasBrand(r.manufacturer,'Huawei')&&hasBrand(r.model,'HG8546M'),
  assess:()=>[
    {id:'status',label:'Router status',level:'basic',state:'unknown',reason:'No exact hardware-revision and firmware tuple has passed read-only browser validation; identify and test the owner-authorized local interface first.'},
    {id:'clients',label:'Connected devices',level:'basic',state:'unknown',reason:'Not verified on the exact hardware revision and firmware.'},
    {id:'counters',label:'Traffic counters',level:'basic',state:'unknown',reason:'A supported local API or read-only counter source must be confirmed.'},
    {id:'dns',label:'DNS visibility',level:'advanced',state:'unknown',reason:'No exact-firmware DNS log or owner-authorized local resolver integration has been verified.'},
    {id:'controls',label:'Network access controls',level:'advanced',state:'unknown',reason:'No write action is enabled until a safe firmware-specific API is verified.'},
    {id:'pcap',label:'Packet capture',level:'gateway',state:'unsupported',reason:'The router web interface alone is not a verified packet-capture source.'}
  ]
};

const vendorAdapters:Adapter[] = [
  {id:'huawei-family',label:'Huawei',matches:r=>hasBrand(r.manufacturer,'Huawei')||hasBrand(r.model,'EchoLife'),assess:()=>unknownCapabilities('Huawei model, hardware revision, firmware and owner-authorized management interface must be verified.')},

  {id:'openwrt',label:'OpenWrt',matches:r=>hasBrand(r.manufacturer,'OpenWrt')||hasBrand(r.model,'OpenWrt'),assess:()=>unknownCapabilities('OpenWrt identity was supplied, but the exact release, enabled services and authenticated API have not been verified.')},
  {id:'mikrotik-routeros',label:'MikroTik RouterOS',matches:r=>hasBrand(r.manufacturer,'MikroTik')||hasBrand(r.model,'RouterOS')||hasBrand(r.model,'RouterBOARD')||/^(?:hAP|CCR|RouterBOARD)(?:[-\s]|\d|$)/i.test(r.model.trim()),assess:()=>unknownCapabilities('MikroTik identity was supplied, but RouterOS version, enabled API services and permissions have not been verified.')},
  {id:'opnsense',label:'OPNsense',matches:r=>hasBrand(r.manufacturer,'OPNsense')||hasBrand(r.model,'OPNsense'),assess:()=>unknownCapabilities('OPNsense identity was supplied, but version, API plugin/configuration and permissions have not been verified.')},
  {id:'tp-link',label:'TP-Link',matches:r=>hasBrand(r.manufacturer,'TP-Link')||hasBrand(r.model,'Deco')||hasBrand(r.model,'Archer')||hasBrand(r.model,'Omada'),assess:()=>unknownCapabilities('TP-Link model and firmware-specific management interfaces must be verified before enabling capabilities.')},
  {id:'asus',label:'ASUS',matches:r=>hasBrand(r.manufacturer,'ASUS')||hasBrand(r.model,'ZenWiFi'),assess:()=>unknownCapabilities('ASUS model, firmware family and authenticated management interface must be verified.')},
  {id:'netgear',label:'NETGEAR',matches:r=>hasBrand(r.manufacturer,'NETGEAR')||hasBrand(r.model,'Orbi')||hasBrand(r.model,'Nighthawk'),assess:()=>unknownCapabilities('NETGEAR model and firmware-specific management interface must be verified.')},
  {id:'d-link',label:'D-Link',matches:r=>hasBrand(r.manufacturer,'D-Link')||/^DIR[-\s]/i.test(r.model.trim())||hasBrand(r.model,'COVR'),assess:()=>unknownCapabilities('D-Link model and firmware-specific management interface must be verified.')},
  {id:'tenda',label:'Tenda',matches:r=>hasBrand(r.manufacturer,'Tenda')||/^Nova(?:[-\s]|$)/i.test(r.model.trim()),assess:()=>unknownCapabilities('Tenda model and firmware-specific management interface must be verified.')},
  {id:'mercusys',label:'Mercusys',matches:r=>hasBrand(r.manufacturer,'Mercusys')||/^Halo(?:[-\s]|$)/i.test(r.model.trim()),assess:()=>unknownCapabilities('Mercusys model and firmware-specific management interface must be verified.')},
  {id:'nokia',label:'Nokia',matches:r=>hasBrand(r.manufacturer,'Nokia')||/^Beacon(?:[-\s]|$)/i.test(r.model.trim()),assess:()=>unknownCapabilities('Nokia router/ONT model, ISP provisioning and authorized management interface must be verified.')},
  {id:'fiberhome',label:'FiberHome',matches:r=>hasBrand(r.manufacturer,'FiberHome')||/^AN\d{4,}/i.test(r.model.trim()),assess:()=>unknownCapabilities('FiberHome router/ONT model, firmware and ISP-managed access must be verified.')},
  {id:'zte',label:'ZTE',matches:r=>hasBrand(r.manufacturer,'ZTE')||/^ZXHN[-\s]/i.test(r.model.trim()),assess:()=>unknownCapabilities('ZTE model, ISP-customized firmware and authorized management interface must be verified.')},
  {id:'zyxel',label:'Zyxel',matches:r=>hasBrand(r.manufacturer,'Zyxel')||/^Armor(?:[-\s]|$)/i.test(r.model.trim()),assess:()=>unknownCapabilities('Zyxel model, firmware family and authenticated management interface must be verified.')},
  {id:'linksys',label:'Linksys',matches:r=>hasBrand(r.manufacturer,'Linksys')||hasBrand(r.model,'Velop'),assess:()=>unknownCapabilities('Linksys model, firmware family and authenticated management interface must be verified.')},
  {id:'xiaomi',label:'Xiaomi',matches:r=>hasBrand(r.manufacturer,'Xiaomi')||hasBrand(r.model,'Mi Router')||hasBrand(r.model,'Redmi Router'),assess:()=>unknownCapabilities('Xiaomi router model, firmware and owner-authorized API must be verified.')},
  {id:'ubiquiti',label:'Ubiquiti',matches:r=>hasBrand(r.manufacturer,'Ubiquiti')||hasBrand(r.model,'UniFi')||hasBrand(r.model,'EdgeRouter'),assess:()=>unknownCapabilities('Ubiquiti model family, controller/API availability and permissions must be verified.')},
  {id:'cisco',label:'Cisco',matches:r=>hasBrand(r.manufacturer,'Cisco'),assess:()=>unknownCapabilities('Cisco platform, software release, management plane and least-privilege API access must be verified.')},
  {id:'aruba',label:'Aruba',matches:r=>hasBrand(r.manufacturer,'Aruba')||hasBrand(r.model,'Instant On'),assess:()=>unknownCapabilities('Aruba platform, controller/cloud dependency and authorized management API must be verified.')},
  {id:'juniper',label:'Juniper',matches:r=>hasBrand(r.manufacturer,'Juniper'),assess:()=>unknownCapabilities('Juniper platform, Junos release and authenticated management interface must be verified.')},
  {id:'draytek',label:'DrayTek',matches:r=>hasBrand(r.manufacturer,'DrayTek'),assess:()=>unknownCapabilities('DrayTek model, firmware and authenticated management API must be verified.')},
  {id:'ruijie',label:'Ruijie',matches:r=>hasBrand(r.manufacturer,'Ruijie')||hasBrand(r.manufacturer,'Reyee'),assess:()=>unknownCapabilities('Ruijie/Reyee model, cloud/controller dependency and authorized API must be verified.')},
  {id:'cudy',label:'Cudy',matches:r=>hasBrand(r.manufacturer,'Cudy'),assess:()=>unknownCapabilities('Cudy model and firmware-specific management interface must be verified.')},
  {id:'gl-inet',label:'GL.iNet',matches:r=>hasBrand(r.manufacturer,'GL.iNet')||hasBrand(r.manufacturer,'GL Inet')||/^(?:Slate|Beryl|Opal)(?:[-\s]|$)/i.test(r.model.trim()),assess:()=>unknownCapabilities('GL.iNet model, firmware release and enabled authenticated services must be verified.')},
  {id:'keenetic',label:'Keenetic',matches:r=>hasBrand(r.manufacturer,'Keenetic'),assess:()=>unknownCapabilities('Keenetic model, NDMS release and authenticated management interface must be verified.')},
  {id:'avm-fritz',label:'AVM FRITZ!Box',matches:r=>hasBrand(r.manufacturer,'AVM')||hasBrand(r.model,'FRITZ Box'),assess:()=>unknownCapabilities('AVM FRITZ!Box model, FRITZ!OS release and owner-authorized API must be verified.')},
  {id:'arris',label:'ARRIS',matches:r=>hasBrand(r.manufacturer,'ARRIS'),assess:()=>unknownCapabilities('ARRIS gateway model, ISP-customized firmware and management permissions must be verified.')},
  {id:'technicolor',label:'Technicolor',matches:r=>hasBrand(r.manufacturer,'Technicolor'),assess:()=>unknownCapabilities('Technicolor gateway model, firmware and ISP-managed access must be verified.')},
  {id:'sagemcom',label:'Sagemcom',matches:r=>hasBrand(r.manufacturer,'Sagemcom'),assess:()=>unknownCapabilities('Sagemcom gateway model, firmware and authorized management interface must be verified.')},
  {id:'sercomm',label:'Sercomm',matches:r=>hasBrand(r.manufacturer,'Sercomm'),assess:()=>unknownCapabilities('Sercomm gateway model, ISP firmware and authorized management interface must be verified.')},
  {id:'arcadyan',label:'Arcadyan',matches:r=>hasBrand(r.manufacturer,'Arcadyan'),assess:()=>unknownCapabilities('Arcadyan gateway model, firmware and authorized management interface must be verified.')},
  {id:'totolink',label:'TOTOLINK',matches:r=>hasBrand(r.manufacturer,'TOTOLINK'),assess:()=>unknownCapabilities('TOTOLINK model and firmware-specific management interface must be verified.')},
  {id:'synology',label:'Synology Router',matches:r=>hasBrand(r.manufacturer,'Synology'),assess:()=>unknownCapabilities('Synology router model, SRM release and authenticated management API must be verified.')},
  {id:'calix',label:'Calix',matches:r=>hasBrand(r.manufacturer,'Calix'),assess:()=>unknownCapabilities('Calix gateway model, service-provider provisioning and authorized management path must be verified.')},
  {id:'adtran',label:'Adtran',matches:r=>hasBrand(r.manufacturer,'Adtran'),assess:()=>unknownCapabilities('Adtran gateway model, firmware and service-provider management permissions must be verified.')},
  {id:'google-nest',label:'Google Nest Wifi',matches:r=>hasBrand(r.model,'Nest Wifi')||(hasBrand(r.manufacturer,'Google')&&hasBrand(r.model,'Nest')),assess:()=>unknownCapabilities('Google Nest Wifi model, software release and owner-authorized management path must be verified.')},
  {id:'eero',label:'eero',matches:r=>hasBrand(r.manufacturer,'eero')||(hasBrand(r.manufacturer,'Amazon')&&hasBrand(r.model,'eero')),assess:()=>unknownCapabilities('eero model, software release, subscription-independent local API availability and owner authorization must be verified.')},
  {id:'belkin',label:'Belkin',matches:r=>hasBrand(r.manufacturer,'Belkin'),assess:()=>unknownCapabilities('Belkin router model, firmware and authenticated management interface must be verified.')},
  {id:'buffalo',label:'Buffalo',matches:r=>hasBrand(r.manufacturer,'Buffalo'),assess:()=>unknownCapabilities('Buffalo router model, firmware and authenticated management interface must be verified.')},
  {id:'fortinet',label:'Fortinet FortiGate',matches:r=>hasBrand(r.manufacturer,'Fortinet')||hasBrand(r.model,'FortiGate'),assess:()=>unknownCapabilities('Fortinet platform, FortiOS release, local API configuration and least-privilege permissions must be verified.')},
  {id:'sophos',label:'Sophos Firewall',matches:r=>hasBrand(r.manufacturer,'Sophos')||hasBrand(r.model,'Sophos Firewall'),assess:()=>unknownCapabilities('Sophos Firewall model, SFOS release and authenticated management API must be verified.')},
  {id:'sonicwall',label:'SonicWall',matches:r=>hasBrand(r.manufacturer,'SonicWall')||hasBrand(r.model,'SonicWall'),assess:()=>unknownCapabilities('SonicWall appliance, SonicOS release and least-privilege management API must be verified.')},
  {id:'palo-alto',label:'Palo Alto Networks',matches:r=>hasBrand(r.manufacturer,'Palo Alto Networks')||hasBrand(r.model,'PAN OS'),assess:()=>unknownCapabilities('Palo Alto platform, PAN-OS release and authenticated management API permissions must be verified.')},
  {id:'netgate-pfsense',label:'Netgate / pfSense',matches:r=>hasBrand(r.manufacturer,'Netgate')||hasBrand(r.model,'pfSense'),assess:()=>unknownCapabilities('Netgate appliance or pfSense installation, software release and authenticated API permissions must be verified.')},
  {id:'firewalla',label:'Firewalla',matches:r=>hasBrand(r.manufacturer,'Firewalla')||hasBrand(r.model,'Firewalla'),assess:()=>unknownCapabilities('Firewalla model, software release, supported local integration and owner authorization must be verified.')},
  {id:'ruckus',label:'Ruckus',matches:r=>hasBrand(r.manufacturer,'Ruckus'),assess:()=>unknownCapabilities('Ruckus platform, controller dependency, firmware and authorized management API must be verified.')},
  {id:'cambium',label:'Cambium Networks',matches:r=>hasBrand(r.manufacturer,'Cambium')||hasBrand(r.model,'cnPilot'),assess:()=>unknownCapabilities('Cambium platform, cnMaestro dependency, firmware and authorized management interface must be verified.')},
  {id:'extreme-networks',label:'Extreme Networks',matches:r=>hasBrand(r.manufacturer,'Extreme Networks'),assess:()=>unknownCapabilities('Extreme Networks platform, operating system release and authenticated management API must be verified.')},
  {id:'comtrend',label:'Comtrend',matches:r=>hasBrand(r.manufacturer,'Comtrend'),assess:()=>unknownCapabilities('Comtrend gateway model, ISP firmware and authorized management path must be verified.')},
  {id:'mitrastar',label:'MitraStar',matches:r=>hasBrand(r.manufacturer,'MitraStar'),assess:()=>unknownCapabilities('MitraStar gateway model, firmware and ISP-managed access must be verified.')},
  {id:'vantiva',label:'Vantiva',matches:r=>hasBrand(r.manufacturer,'Vantiva'),assess:()=>unknownCapabilities('Vantiva gateway model, firmware and authorized management interface must be verified.')},
  {id:'engenius',label:'EnGenius',matches:r=>hasBrand(r.manufacturer,'EnGenius'),assess:()=>unknownCapabilities('EnGenius model, firmware/controller mode and authenticated management interface must be verified.')},
  {id:'peplink',label:'Peplink',matches:r=>hasBrand(r.manufacturer,'Peplink'),assess:()=>unknownCapabilities('Peplink model, firmware, InControl dependency and local authorized management API must be verified.')},
  {id:'watchguard',label:'WatchGuard',matches:r=>hasBrand(r.manufacturer,'WatchGuard')||hasBrand(r.model,'Firebox'),assess:()=>unknownCapabilities('WatchGuard Firebox model, Fireware release and authenticated management API must be verified.')}
];

const generic:Adapter={
  id:'generic',
  label:'Generic router',
  matches:()=>true,
  assess:()=>unknownCapabilities('A supported management protocol and exact router capabilities must be identified.')
};

const registry=[huaweiHs8145c5,huaweiHg8546m,...vendorAdapters,generic];

function readUsableIdentity(value:unknown):RouterIdentity|null {
  try {
    if(value===null||typeof value!=='object'||Array.isArray(value))return null;
    const prototype=Object.getPrototypeOf(value);
    if(prototype!==Object.prototype&&prototype!==null)return null;
    const allowed=new Set(['manufacturer','model','hardwareRevision','firmware','confidence']);
    const keys=Reflect.ownKeys(value);
    if(keys.some(key=>typeof key!=='string'||!allowed.has(key)))return null;
    for(const key of ['manufacturer','model','confidence'])if(!keys.includes(key))return null;
    const descriptors=Object.getOwnPropertyDescriptors(value);
    for(const key of keys) {
      const descriptor=descriptors[key as string];
      if(!descriptor||!descriptor.enumerable||!Object.hasOwn(descriptor,'value'))return null;
    }
    const manufacturer=descriptors.manufacturer.value;
    const model=descriptors.model.value;
    const confidence=descriptors.confidence.value;
    const hardwareRevision=descriptors.hardwareRevision?.value;
    const firmware=descriptors.firmware?.value;
    if(typeof manufacturer!=='string'||typeof model!=='string'||model.trim().length===0)return null;
    if(hardwareRevision!==undefined&&typeof hardwareRevision!=='string')return null;
    if(firmware!==undefined&&typeof firmware!=='string')return null;
    if(confidence!=='verified'&&confidence!=='probable'&&confidence!=='unknown')return null;
    return {manufacturer,model,...(hardwareRevision===undefined?{}:{hardwareRevision}),...(firmware===undefined?{}:{firmware}),confidence};
  } catch {
    return null;
  }
}

function resolveAdapter(value:unknown):{identity:RouterIdentity;adapter:Adapter;valid:boolean} {
  const identity=readUsableIdentity(value);
  if(!identity)return {identity:{manufacturer:'',model:'',confidence:'unknown'},adapter:generic,valid:false};
  try {
    const adapter=registry.find(candidate=>candidate.matches(identity))??generic;
    return {identity,adapter,valid:true};
  } catch {
    return {identity:{manufacturer:'',model:'',confidence:'unknown'},adapter:generic,valid:false};
  }
}

export function identifyAdapter(r:unknown):Pick<Adapter,'id'|'label'> {
  const {adapter}=resolveAdapter(r);
  return {id:adapter.id,label:adapter.label};
}

export function assessCapabilities(r:unknown):Capability[] {
  const {identity,adapter,valid}=resolveAdapter(r);
  try {
    const capabilities=adapter.assess(identity);
    if(valid&&identity.confidence==='verified')return capabilities;
    return capabilities.map(capability=>({
      ...capability,
      state:'unknown',
      reason:'Router identity is not verified. '+capability.reason
    }));
  } catch {
    return generic.assess(identity);
  }
}
