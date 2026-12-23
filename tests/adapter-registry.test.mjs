import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const source = await readFile(new URL('../src/adapters/registry.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022
  }
}).outputText;
const registry = await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'));

test('identifies supported adapter families from verified router identities', () => {
  const cases = [
    [{manufacturer:'Huawei',model:'HG8546M',confidence:'verified'}, 'huawei-hg8546m'],
    [{manufacturer:'OpenWrt',model:'OpenWrt 23.05',confidence:'verified'}, 'openwrt'],
    [{manufacturer:'MikroTik',model:'RouterOS hAP ac2',confidence:'verified'}, 'mikrotik-routeros'],
    [{manufacturer:'OPNsense',model:'OPNsense appliance',confidence:'verified'}, 'opnsense'],
    [{manufacturer:'TP-Link',model:'Archer',confidence:'verified'}, 'tp-link'],
    [{manufacturer:'ZTE',model:'F680',confidence:'verified'}, 'zte'],
    [{manufacturer:'ASUS',model:'RT-AX',confidence:'verified'}, 'asus'],
    [{manufacturer:'NETGEAR',model:'R-series',confidence:'verified'}, 'netgear'],
    [{manufacturer:'D-Link',model:'DIR-series',confidence:'verified'}, 'd-link'],
    [{manufacturer:'Tenda',model:'AC-series',confidence:'verified'}, 'tenda'],
    [{manufacturer:'Mercusys',model:'MR-series',confidence:'verified'}, 'mercusys'],
    [{manufacturer:'Nokia',model:'G-2425G-A',confidence:'verified'}, 'nokia'],
    [{manufacturer:'FiberHome',model:'AN5506',confidence:'verified'}, 'fiberhome'],
    [{manufacturer:'Zyxel',model:'AX-series',confidence:'verified'}, 'zyxel'],
    [{manufacturer:'Linksys',model:'Velop',confidence:'verified'}, 'linksys'],
    [{manufacturer:'Xiaomi',model:'AX3000',confidence:'verified'}, 'xiaomi'],
    [{manufacturer:'Ubiquiti',model:'UniFi Dream Machine',confidence:'verified'}, 'ubiquiti'],
    [{manufacturer:'Cisco',model:'RV-series',confidence:'verified'}, 'cisco'],
    [{manufacturer:'Aruba',model:'Instant On AP',confidence:'verified'}, 'aruba'],
    [{manufacturer:'Juniper',model:'SRX',confidence:'verified'}, 'juniper'],
    [{manufacturer:'DrayTek',model:'Vigor',confidence:'verified'}, 'draytek'],
    [{manufacturer:'Ruijie',model:'Reyee',confidence:'verified'}, 'ruijie'],
    [{manufacturer:'Cudy',model:'WR-series',confidence:'verified'}, 'cudy'],
    [{manufacturer:'GL.iNet',model:'Flint',confidence:'verified'}, 'gl-inet'],
    [{manufacturer:'Keenetic',model:'Giga',confidence:'verified'}, 'keenetic'],
    [{manufacturer:'AVM',model:'FRITZ!Box 7590',confidence:'verified'}, 'avm-fritz'],
    [{manufacturer:'ARRIS',model:'TG-series',confidence:'verified'}, 'arris'],
    [{manufacturer:'Technicolor',model:'CGM-series',confidence:'verified'}, 'technicolor'],
    [{manufacturer:'Sagemcom',model:'F@st-series',confidence:'verified'}, 'sagemcom'],
    [{manufacturer:'Sercomm',model:'router gateway',confidence:'verified'}, 'sercomm'],
    [{manufacturer:'Arcadyan',model:'gateway',confidence:'verified'}, 'arcadyan'],
    [{manufacturer:'TOTOLINK',model:'A-series',confidence:'verified'}, 'totolink'],
    [{manufacturer:'Synology',model:'RT-series',confidence:'verified'}, 'synology'],
    [{manufacturer:'Calix',model:'GigaSpire',confidence:'verified'}, 'calix'],
    [{manufacturer:'Adtran',model:'SDX',confidence:'verified'}, 'adtran'],
    [{manufacturer:'Google',model:'Nest Wifi Pro',confidence:'verified'}, 'google-nest'],
    [{manufacturer:'Amazon',model:'eero Pro 6E',confidence:'verified'}, 'eero'],
    [{manufacturer:'Belkin International',model:'RT-series',confidence:'verified'}, 'belkin'],
    [{manufacturer:'Buffalo',model:'AirStation',confidence:'verified'}, 'buffalo'],
    [{manufacturer:'Fortinet',model:'FortiGate 60F',confidence:'verified'}, 'fortinet'],
    [{manufacturer:'Sophos',model:'XGS Firewall',confidence:'verified'}, 'sophos'],
    [{manufacturer:'SonicWall',model:'TZ-series',confidence:'verified'}, 'sonicwall'],
    [{manufacturer:'Palo Alto Networks',model:'PA-series',confidence:'verified'}, 'palo-alto'],
    [{manufacturer:'Netgate',model:'6100',confidence:'verified'}, 'netgate-pfsense'],
    [{manufacturer:'Unknown',model:'pfSense Plus appliance',confidence:'verified'}, 'netgate-pfsense'],
    [{manufacturer:'Firewalla',model:'Gold Plus',confidence:'verified'}, 'firewalla'],
    [{manufacturer:'Ruckus',model:'R-series',confidence:'verified'}, 'ruckus'],
    [{manufacturer:'Cambium Networks',model:'cnPilot',confidence:'verified'}, 'cambium'],
    [{manufacturer:'Extreme Networks',model:'Switch/router',confidence:'verified'}, 'extreme-networks'],
    [{manufacturer:'Comtrend',model:'VR-series',confidence:'verified'}, 'comtrend'],
    [{manufacturer:'MitraStar',model:'GPT-series',confidence:'verified'}, 'mitrastar'],
    [{manufacturer:'Vantiva',model:'TG-series',confidence:'verified'}, 'vantiva'],
    [{manufacturer:'EnGenius',model:'ESR-series',confidence:'verified'}, 'engenius'],
    [{manufacturer:'Peplink',model:'Balance 20X',confidence:'verified'}, 'peplink'],
    [{manufacturer:'WatchGuard',model:'Firebox T-series',confidence:'verified'}, 'watchguard']
  ];
  for (const [identity, expected] of cases) {
    assert.equal(registry.identifyAdapter(identity).id, expected);
  }
});

test('falls back to the generic adapter for an unrecognized router', () => {
  assert.deepEqual(
    registry.identifyAdapter({manufacturer:'Unknown Co',model:'Mystery',confidence:'verified'}),
    {id:'generic',label:'Generic router'}
  );
});

test('unverified identities cannot expose available capabilities', () => {
  for (const confidence of ['probable', 'unknown']) {
    const capabilities = registry.assessCapabilities({
      manufacturer:'OpenWrt',model:'OpenWrt',confidence
    });
    assert.ok(capabilities.length > 0);
    assert.ok(capabilities.every(capability => capability.state === 'unknown'));
    assert.ok(capabilities.every(capability => capability.reason.startsWith('Router identity is not verified. ')));
  }
});

test('verified identity retains conservative capability states', () => {
  const capabilities = registry.assessCapabilities({
    manufacturer:'Huawei',model:'HG8546M',confidence:'verified'
  });
  assert.equal(capabilities.find(capability => capability.id === 'pcap')?.state, 'unsupported');
  assert.equal(capabilities.find(capability => capability.id === 'status')?.state, 'unknown');
  assert.equal(capabilities.find(capability => capability.id === 'dns')?.state, 'unknown');
  assert.ok(capabilities.every(capability => capability.state !== 'available'));
});

test('matches vendor names across punctuation, case and Unicode compatibility forms', () => {
  const cases = [
    [{manufacturer:'TP Link Technologies',model:'Archer AX',confidence:'verified'}, 'tp-link'],
    [{manufacturer:'MİKROTİK',model:'RouterOS 7',confidence:'verified'}, 'mikrotik-routeros'],
    [{manufacturer:'Ｄ－Ｌｉｎｋ',model:'DIR-825',confidence:'verified'}, 'd-link'],
    [{manufacturer:'ASUS®',model:'RT-AX',confidence:'verified'}, 'asus'],
    [{manufacturer:'Huawei Technologies Co., Ltd.',model:'HG8546M V2',confidence:'verified'}, 'huawei-hg8546m']
  ];
  for (const [identity, expected] of cases) {
    assert.equal(registry.identifyAdapter(identity).id, expected);
  }
});

test('does not identify vendors from unrelated words that merely contain a brand name', () => {
  const cases = [
    {manufacturer:'NotOpenWrtBox',model:'Mystery',confidence:'verified'},
    {manufacturer:'RouterOSLike Systems',model:'Mystery',confidence:'verified'},
    {manufacturer:'NotHuawei',model:'HG8546Mish',confidence:'verified'},
    {manufacturer:'Example ASUSish Devices',model:'Mystery',confidence:'verified'}
  ];
  for (const identity of cases) {
    assert.equal(registry.identifyAdapter(identity).id, 'generic');
  }
});

test('recognizes distinctive router product families when manufacturer is missing', () => {
  const cases = [
    [{manufacturer:'',model:'Deco X50',confidence:'unknown'}, 'tp-link'],
    [{manufacturer:'',model:'Archer AX55',confidence:'unknown'}, 'tp-link'],
    [{manufacturer:'',model:'Omada ER605',confidence:'unknown'}, 'tp-link'],
    [{manufacturer:'',model:'Orbi RBK752',confidence:'unknown'}, 'netgear'],
    [{manufacturer:'',model:'Nighthawk RAX50',confidence:'unknown'}, 'netgear'],
    [{manufacturer:'',model:'Velop MX4200',confidence:'unknown'}, 'linksys'],
    [{manufacturer:'',model:'ZenWiFi XT8',confidence:'unknown'}, 'asus'],
    [{manufacturer:'',model:'Beacon 2',confidence:'unknown'}, 'nokia'],
    [{manufacturer:'',model:'Mi Router AX3000',confidence:'unknown'}, 'xiaomi'],
    [{manufacturer:'',model:'Redmi Router AX6',confidence:'unknown'}, 'xiaomi']
  ];
  for (const [identity, expected] of cases) {
    assert.equal(registry.identifyAdapter(identity).id, expected);
  }
});

test('model-family recognition never upgrades unverified router capabilities', () => {
  for (const [manufacturer, model] of [
    ['', 'Deco X50'],
    ['', 'Orbi RBK752'],
    ['', 'ZenWiFi XT8']
  ]) {
    const capabilities = registry.assessCapabilities({manufacturer,model,confidence:'unknown'});
    assert.ok(capabilities.length > 0);
    assert.ok(capabilities.every(capability => capability.state === 'unknown'));
  }
});
 
test('recognizes additional ISP, OEM and router product families without manufacturer metadata', () => {
  const cases = [
    [{manufacturer:'',model:'EchoLife EG8145V5',confidence:'unknown'}, 'huawei-family'],
    [{manufacturer:'',model:'ZXHN F670L',confidence:'unknown'}, 'zte'],
    [{manufacturer:'',model:'AN5506-04-F',confidence:'unknown'}, 'fiberhome'],
    [{manufacturer:'',model:'DIR-825',confidence:'unknown'}, 'd-link'],
    [{manufacturer:'',model:'COVR-X1870',confidence:'unknown'}, 'd-link'],
    [{manufacturer:'',model:'Nova MW6',confidence:'unknown'}, 'tenda'],
    [{manufacturer:'',model:'Halo H80X',confidence:'unknown'}, 'mercusys'],
    [{manufacturer:'',model:'Armor G5',confidence:'unknown'}, 'zyxel'],
    [{manufacturer:'',model:'Slate AX',confidence:'unknown'}, 'gl-inet'],
    [{manufacturer:'',model:'Beryl AX',confidence:'unknown'}, 'gl-inet'],
    [{manufacturer:'',model:'hAP ax3',confidence:'unknown'}, 'mikrotik-routeros'],
    [{manufacturer:'',model:'CCR2004',confidence:'unknown'}, 'mikrotik-routeros']
  ];
  for (const [identity, expected] of cases) {
    assert.equal(registry.identifyAdapter(identity).id, expected);
  }
});

test('new model aliases remain metadata-only until identity is verified', () => {
  for (const model of ['EchoLife EG8145V5','ZXHN F670L','AN5506-04-F','DIR-825','Nova MW6','Halo H80X','Slate AX','hAP ax3']) {
    const capabilities = registry.assessCapabilities({manufacturer:'',model,confidence:'unknown'});
    assert.ok(capabilities.length > 0);
    assert.ok(capabilities.every(capability => capability.state === 'unknown'));
  }
});

test('does not treat common words inside unrelated model descriptions as vendor aliases', () => {
  const cases = [
    {manufacturer:'',model:'Gateway Nova firmware build',confidence:'unknown'},
    {manufacturer:'',model:'Enterprise Halo controller',confidence:'unknown'},
    {manufacturer:'',model:'Portable device Armor case router accessory',confidence:'unknown'},
    {manufacturer:'',model:'Portable device Slate edition',confidence:'unknown'}
  ];
  for (const identity of cases) {
    assert.equal(registry.identifyAdapter(identity).id, 'generic');
  }
});
