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
    [{manufacturer:'Mercusys',model:'MR-series',confidence:'verified'}, 'mercusys']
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
  assert.equal(capabilities.find(capability => capability.id === 'status')?.state, 'requires_setup');
  assert.ok(capabilities.every(capability => capability.state !== 'available'));
});

test('matches vendor names across punctuation, case and Unicode compatibility forms', () => {
  const cases = [
    [{manufacturer:'TP Link Technologies',model:'Archer AX',confidence:'verified'}, 'tp-link'],
    [{manufacturer:'MİKRO TİK',model:'RouterOS 7',confidence:'verified'}, 'mikrotik-routeros'],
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
