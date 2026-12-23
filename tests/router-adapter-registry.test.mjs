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
