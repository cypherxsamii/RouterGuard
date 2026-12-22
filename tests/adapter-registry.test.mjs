import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../src/adapters/registry.ts', import.meta.url), 'utf8');

const vendors = [
  ['huawei-hg8546m', 'Huawei HG8546M'],
  ['openwrt', 'OpenWrt'],
  ['mikrotik-routeros', 'MikroTik RouterOS'],
  ['opnsense', 'OPNsense'],
  ['tp-link', 'TP-Link'],
  ['zte', 'ZTE'],
  ['asus', 'ASUS'],
  ['netgear', 'NETGEAR'],
  ['d-link', 'D-Link'],
  ['tenda', 'Tenda'],
  ['mercusys', 'Mercusys']
];

test('adapter registry contains the expected vendor families and labels', () => {
  for (const [id, label] of vendors) {
    assert.ok(source.includes("id:'" + id + "'"), 'missing adapter id: ' + id);
    assert.ok(source.includes("label:'" + label + "'"), 'missing adapter label: ' + label);
  }
  assert.match(source, /id:'generic'/);
});

test('unverified identities downgrade all assessed capabilities to unknown', () => {
  assert.match(source, /if\(r\.confidence==='verified'\)return capabilities;/);
  assert.match(source, /state:'unknown'/);
  assert.match(source, /Router identity is not verified\./);
});

test('Huawei packet capture remains explicitly unsupported', () => {
  assert.match(source, /id:'pcap',[\s\S]*?state:'unsupported'/);
});
