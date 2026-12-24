import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const manifest = JSON.parse(await readFile(new URL('../extension/manifest.json', import.meta.url), 'utf8'));
const worker = await readFile(new URL('../extension/service-worker.js', import.meta.url), 'utf8');
const readme = await readFile(new URL('../extension/README.md', import.meta.url), 'utf8');
const popup = await readFile(new URL('../extension/popup.html', import.meta.url), 'utf8');

test('deferred browser connector does not require a PC agent or native messaging', () => {
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.background.service_worker, 'service-worker.js');
  assert.equal(manifest.permissions.includes('nativeMessaging'), false);
  assert.equal(manifest.permissions.includes('alarms'), false);
  assert.equal(manifest.host_permissions, undefined);
  assert.equal(manifest.optional_host_permissions, undefined);
});

test('deferred connector performs no gateway discovery or router communication', () => {
  assert.equal(worker.includes('sendNativeMessage'), false);
  assert.equal(worker.includes('fetch('), false);
  assert.equal(worker.includes('get_network_context'), false);
  assert.ok(worker.includes('requiresLocalAgent: false'));
  assert.ok(readme.includes('does not require a PC application'));
  assert.ok(popup.includes('Connector (Deferred)'));
  assert.equal(popup.includes('optional PC agent'), false);
});

test('connector has no broad browsing-history or cookie permissions', () => {
  assert.equal(manifest.permissions.includes('history'), false);
  assert.equal(manifest.permissions.includes('cookies'), false);
  assert.equal(manifest.permissions.includes('webRequest'), false);
});
