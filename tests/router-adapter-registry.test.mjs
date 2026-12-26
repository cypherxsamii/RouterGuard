import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';

const source = await readFile(new URL('../src/adapters/registry.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: {module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022}
}).outputText;
const registry = await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'));

const identity = (manufacturer, model, confidence = 'probable') => ({
  manufacturer, model, confidence
});

test('exact Huawei HG8546M is selected ahead of the broad Huawei family', () => {
  assert.deepEqual(
    registry.identifyAdapter(identity('Huawei', 'HG8546M')).id,
    'huawei-hg8546m'
  );
  assert.equal(registry.identifyAdapter(identity('Huawei', 'EchoLife EG8145V5')).id, 'huawei-family');
});

test('known vendor model aliases resolve to their vendor family', () => {
  const cases = [
    ['MikroTik', 'hAP ax3', 'mikrotik-routeros'],
    ['Unknown', 'Archer AX55', 'tp-link'],
    ['Unknown', 'Deco X50', 'tp-link'],
    ['Unknown', 'Orbi RBR750', 'netgear'],
    ['Unknown', 'DIR-825', 'd-link'],
    ['Unknown', 'ZXHN F660', 'zte'],
    ['Unknown', 'FRITZ!Box 7590', 'avm-fritz'],
    ['Unknown', 'UniFi Dream Machine', 'ubiquiti'],
    ['Unknown', 'FortiGate 60F', 'fortinet'],
    ['Unknown', 'Firebox T40', 'watchguard']
  ];
  for (const [manufacturer, model, expected] of cases) {
    assert.equal(registry.identifyAdapter(identity(manufacturer, model)).id, expected, model);
  }
});

test('vendor matching normalizes case and trademark punctuation without substring collisions', () => {
  assert.equal(registry.identifyAdapter(identity('tP-LiNk', 'Archer AX10')).id, 'tp-link');
  assert.equal(registry.identifyAdapter(identity('ASUS®', 'RT-AX58U')).id, 'asus');
  assert.equal(registry.identifyAdapter(identity('Ciscography', 'Generic Gateway')).id, 'generic');
  assert.equal(registry.identifyAdapter(identity('Unknown', 'OpenWRTish Gateway')).id, 'generic');
});

test('unknown identity confidence downgrades every matched capability to unknown', () => {
  for (const candidate of [
    identity('Huawei', 'HG8546M', 'probable'),
    identity('TP-Link', 'Archer AX55', 'unknown'),
    identity('OpenWrt', 'OpenWrt One', 'probable')
  ]) {
    const capabilities = registry.assessCapabilities(candidate);
    assert.ok(capabilities.length > 0);
    assert.ok(capabilities.every(capability => capability.state === 'unknown'));
    assert.ok(capabilities.every(capability => capability.reason.startsWith('Router identity is not verified.')));
  }
});

test('Huawei HG8546M stays unverified until an exact firmware integration is validated', () => {
  for (const candidate of [
    identity('Huawei', 'HG8546M', 'verified'),
    { manufacturer: 'Huawei', model: 'HG8546M', firmware: 'V5R020C00S255', confidence: 'verified' }
  ]) {
    const capabilities = registry.assessCapabilities(candidate);
    assert.equal(capabilities.find(capability => capability.id === 'status').state, 'unknown');
    assert.equal(capabilities.find(capability => capability.id === 'clients').state, 'unknown');
    assert.equal(capabilities.find(capability => capability.id === 'counters').state, 'unknown');
    assert.equal(capabilities.find(capability => capability.id === 'dns').state, 'unknown');
    assert.equal(capabilities.find(capability => capability.id === 'controls').state, 'unknown');
    assert.equal(capabilities.find(capability => capability.id === 'pcap').state, 'unsupported');
  }
});

test('verified vendor identity never upgrades unverified capabilities to available', () => {
  for (const candidate of [
    identity('Huawei', 'HG8546M', 'verified'),
    identity('TP-Link', 'Archer AX55', 'verified'),
    identity('OpenWrt', 'OpenWrt One', 'verified'),
    identity('MikroTik', 'hAP ax3', 'verified')
  ]) {
    const capabilities = registry.assessCapabilities(candidate);
    assert.ok(capabilities.length > 0);
    assert.ok(capabilities.every(capability => capability.state !== 'available'));
  }
});

test('generic fallback remains conservative for unknown manufacturers and models', () => {
  const candidate = identity('Unlisted Vendor', 'Model Z-9000', 'verified');
  assert.equal(registry.identifyAdapter(candidate).id, 'generic');
  assert.ok(registry.assessCapabilities(candidate).every(capability => capability.state === 'unknown'));
});


test('malformed router identities safely use generic unknown fallback', () => {
  const malformed = [
    null,
    undefined,
    [],
    'Huawei HG8546M',
    42,
    {},
    { manufacturer: 'Huawei', model: 'HG8546M' },
    { manufacturer: 42, model: 'HG8546M', confidence: 'verified' },
    { manufacturer: 'Huawei', model: {}, confidence: 'verified' },
    { manufacturer: 'Huawei', model: 'HG8546M', confidence: 'admin' },
    Object.assign(Object.create({ manufacturer: 'Huawei' }), {
      model: 'HG8546M', confidence: 'verified'
    }),
    new Date()
  ];
  for (const candidate of malformed) {
    assert.equal(registry.identifyAdapter(candidate).id, 'generic');
    const capabilities = registry.assessCapabilities(candidate);
    assert.ok(capabilities.length > 0);
    assert.ok(capabilities.every(capability => capability.state === 'unknown'));
  }
});

test('throwing proxy identities fail closed without throwing', () => {
  const candidate = new Proxy({}, {
    getPrototypeOf() { throw new Error('blocked'); }
  });
  assert.doesNotThrow(() => registry.identifyAdapter(candidate));
  assert.equal(registry.identifyAdapter(candidate).id, 'generic');
  assert.doesNotThrow(() => registry.assessCapabilities(candidate));
  assert.ok(registry.assessCapabilities(candidate).every(capability => capability.state === 'unknown'));
});

test('valid plain router identities preserve exact adapter selection', () => {
  assert.equal(registry.identifyAdapter(identity('Huawei', 'HG8546M', 'verified')).id, 'huawei-hg8546m');
  assert.equal(registry.identifyAdapter(identity('TP-Link', 'Archer AX55', 'verified')).id, 'tp-link');
});


test('every registered vendor family has a conservative representative identity match', () => {
  const cases = [
    ['Huawei', 'EchoLife EG8145V5', 'huawei-family'],
    ['OpenWrt', 'One', 'openwrt'],
    ['MikroTik', 'hAP ax3', 'mikrotik-routeros'],
    ['OPNsense', 'DEC740', 'opnsense'],
    ['TP-Link', 'Archer AX55', 'tp-link'],
    ['ASUS', 'RT-AX58U', 'asus'],
    ['NETGEAR', 'RAX50', 'netgear'],
    ['D-Link', 'DIR-825', 'd-link'],
    ['Tenda', 'AC10', 'tenda'],
    ['Mercusys', 'MR80X', 'mercusys'],
    ['Nokia', 'Beacon 6', 'nokia'],
    ['FiberHome', 'AN5506-04', 'fiberhome'],
    ['ZTE', 'ZXHN F660', 'zte'],
    ['Zyxel', 'Armor G5', 'zyxel'],
    ['Linksys', 'Velop MX4200', 'linksys'],
    ['Xiaomi', 'Mi Router AX9000', 'xiaomi'],
    ['Ubiquiti', 'UniFi Dream Machine', 'ubiquiti'],
    ['Cisco', 'RV340', 'cisco'],
    ['Aruba', 'Instant On AP22', 'aruba'],
    ['Juniper', 'SRX300', 'juniper'],
    ['DrayTek', 'Vigor 2865', 'draytek'],
    ['Ruijie', 'RG-EG105G', 'ruijie'],
    ['Cudy', 'WR3000', 'cudy'],
    ['GL.iNet', 'Beryl AX', 'gl-inet'],
    ['Keenetic', 'Titan', 'keenetic'],
    ['AVM', 'FRITZ!Box 7590', 'avm-fritz'],
    ['ARRIS', 'TG3452', 'arris'],
    ['Technicolor', 'CGM4331', 'technicolor'],
    ['Sagemcom', 'F@st 3890', 'sagemcom'],
    ['Sercomm', 'H500-s', 'sercomm'],
    ['Arcadyan', 'VRV9506', 'arcadyan'],
    ['TOTOLINK', 'A3002RU', 'totolink'],
    ['Synology', 'RT6600ax', 'synology'],
    ['Calix', 'GigaSpire', 'calix'],
    ['Adtran', 'SDX 622v', 'adtran'],
    ['Google', 'Nest Wifi Pro', 'google-nest'],
    ['eero', 'eero 6+', 'eero'],
    ['Belkin', 'RT3200', 'belkin'],
    ['Buffalo', 'WXR-6000AX12S', 'buffalo'],
    ['Fortinet', 'FortiGate 60F', 'fortinet'],
    ['Sophos', 'Sophos Firewall XGS 87', 'sophos'],
    ['SonicWall', 'TZ370', 'sonicwall'],
    ['Palo Alto Networks', 'PA-440', 'palo-alto'],
    ['Netgate', '6100', 'netgate-pfsense'],
    ['Firewalla', 'Gold Plus', 'firewalla'],
    ['Ruckus', 'R750', 'ruckus'],
    ['Cambium', 'cnPilot e410', 'cambium'],
    ['Extreme Networks', 'AP305C', 'extreme-networks'],
    ['Comtrend', 'VR-3031u', 'comtrend'],
    ['MitraStar', 'GPT-2741GNAC', 'mitrastar'],
    ['Vantiva', 'CGM4981', 'vantiva'],
    ['EnGenius', 'ESR580', 'engenius'],
    ['Peplink', 'Balance 20X', 'peplink'],
    ['WatchGuard', 'Firebox T40', 'watchguard']
  ];
  for (const [manufacturer, model, expected] of cases) {
    const label = manufacturer + ' ' + model;
    assert.equal(registry.identifyAdapter(identity(manufacturer, model)).id, expected, label);

    const unverifiedCapabilities = registry.assessCapabilities(identity(manufacturer, model, 'probable'));
    assert.ok(unverifiedCapabilities.length > 0, label + ' should expose a capability assessment');
    assert.ok(
      unverifiedCapabilities.every(capability => capability.state === 'unknown'),
      label + ' must not expose capabilities before identity verification'
    );

    const verifiedCapabilities = registry.assessCapabilities(identity(manufacturer, model, 'verified'));
    assert.ok(
      verifiedCapabilities.every(capability => capability.state !== 'available'),
      label + ' identity alone must not claim a live capability is available'
    );
  }
});


test('router registry rejects accessor fields without invoking getters', () => {
  let getterCalls = 0;
  const candidate = { manufacturer: 'Huawei', model: 'HG8546M', confidence: 'verified' };
  Object.defineProperty(candidate, 'model', {
    enumerable: true,
    get() { getterCalls += 1; return 'HG8546M'; }
  });
  assert.equal(registry.identifyAdapter(candidate).id, 'generic');
  assert.ok(registry.assessCapabilities(candidate).every(capability => capability.state === 'unknown'));
  assert.equal(getterCalls, 0);
});

test('router registry rejects symbol, hidden and unexpected identity fields', () => {
  const symbolField = { manufacturer: 'Huawei', model: 'HG8546M', confidence: 'verified', [Symbol('extra')]: true };
  const hiddenField = { manufacturer: 'Huawei', model: 'HG8546M', confidence: 'verified' };
  Object.defineProperty(hiddenField, 'internal', { value: true, enumerable: false });
  const unexpectedField = { manufacturer: 'Huawei', model: 'HG8546M', confidence: 'verified', password: 'not-allowed' };
  for (const candidate of [symbolField, hiddenField, unexpectedField]) {
    assert.equal(registry.identifyAdapter(candidate).id, 'generic');
    assert.ok(registry.assessCapabilities(candidate).every(capability => capability.state === 'unknown'));
  }
});

test('router registry accepts documented optional firmware as an own data property', () => {
  const candidate = { manufacturer: 'Huawei', model: 'HG8546M', firmware: 'V3R017C10', confidence: 'verified' };
  assert.equal(registry.identifyAdapter(candidate).id, 'huawei-hg8546m');
});


test('connection assistant renders the registry capability assessment without overstating support', async () => {
  const assistant = await readFile(new URL('../src/RouterConnectionAssistant.tsx', import.meta.url), 'utf8');
  assert.ok(assistant.includes("import {assessCapabilities,identifyAdapter} from './adapters/registry';"));
  assert.ok(assistant.includes('const profileIdentity:RouterIdentity={...router,hardwareRevision:details.hardwareRevision.trim(),firmware:(details.firmware||router.firmware||\'\').trim()};'));
  assert.ok(assistant.includes('const capabilities=assessCapabilities(profileIdentity);'));
  assert.ok(assistant.includes('{capabilities.map(capability=>'));
  assert.ok(assistant.includes("capability.state==='available'?'Available'"));
  assert.ok(assistant.includes("capability.state==='requires_setup'?'Setup required'"));
  assert.ok(assistant.includes("capability.state==='unsupported'?'Unsupported':'Not verified'"));
  assert.ok(assistant.includes('Model matching is informational only.'));
  assert.ok(assistant.includes('{capability.reason}'));
  assert.ok(assistant.includes('Vendor API (not implemented)'));
  assert.ok(assistant.includes('SNMP (not implemented)'));
});
