import test from 'node:test';
import assert from 'node:assert/strict';
import { identifyAdapter, assessCapabilities } from '../src/adapters/registry.ts';

const cases = [
  [{ manufacturer: 'Huawei', model: 'HG8546M', confidence: 'verified' }, 'huawei-hg8546m', 'Huawei HG8546M'],
  [{ manufacturer: 'OpenWrt', model: 'Generic x86', confidence: 'verified' }, 'openwrt', 'OpenWrt'],
  [{ manufacturer: 'MikroTik', model: 'RB5009', confidence: 'verified' }, 'mikrotik-routeros', 'MikroTik RouterOS'],
  [{ manufacturer: 'OPNsense', model: 'DEC', confidence: 'verified' }, 'opnsense', 'OPNsense'],
  [{ manufacturer: 'TP-Link', model: 'Archer', confidence: 'verified' }, 'tp-link', 'TP-Link'],
  [{ manufacturer: 'ZTE', model: 'F680', confidence: 'verified' }, 'zte', 'ZTE'],
  [{ manufacturer: 'ASUS', model: 'RT-AX', confidence: 'verified' }, 'asus', 'ASUS'],
  [{ manufacturer: 'NETGEAR', model: 'R7000', confidence: 'verified' }, 'netgear', 'NETGEAR'],
  [{ manufacturer: 'D-Link', model: 'DIR', confidence: 'verified' }, 'd-link', 'D-Link'],
  [{ manufacturer: 'Tenda', model: 'AC', confidence: 'verified' }, 'tenda', 'Tenda'],
  [{ manufacturer: 'Mercusys', model: 'Halo', confidence: 'verified' }, 'mercusys', 'Mercusys'],
  [{ manufacturer: 'Unknown', model: 'Unknown', confidence: 'verified' }, 'generic', 'Generic router']
];

test('adapter registry identifies supported vendor families conservatively', () => {
  for (const [identity, expectedId, expectedLabel] of cases) {
    assert.deepEqual(identifyAdapter(identity), { id: expectedId, label: expectedLabel });
  }
});

test('unverified identity never promotes a capability to available', () => {
  for (const confidence of ['probable', 'unknown']) {
    const capabilities = assessCapabilities({
      manufacturer: 'Huawei',
      model: 'HG8546M',
      firmware: 'owner-entered-version',
      confidence
    });
    assert.ok(capabilities.length > 0);
    assert.ok(capabilities.every(item => item.state === 'unknown'));
  }
});

test('verified identity still does not invent unsupported capabilities', () => {
  const capabilities = assessCapabilities({
    manufacturer: 'Huawei',
    model: 'HG8546M',
    confidence: 'verified'
  });
  assert.equal(capabilities.find(item => item.id === 'pcap')?.state, 'unsupported');
  assert.ok(capabilities.every(item => item.state !== 'available'));
});
