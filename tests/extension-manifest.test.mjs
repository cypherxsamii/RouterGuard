import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const manifest = JSON.parse(await readFile(new URL('../extension/manifest.json', import.meta.url), 'utf8'));

test('RouterGuard connector is a Manifest V3 extension', () => {
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.background.service_worker, 'service-worker.js');
});

test('local agent and router origins are permission-gated', () => {
  assert.ok(manifest.permissions.includes('nativeMessaging'));
  assert.ok(manifest.optional_host_permissions.includes('http://*/*'));
  assert.ok(manifest.optional_host_permissions.includes('https://*/*'));
  assert.equal(manifest.host_permissions, undefined);
});

test('extension has no broad browsing-history or cookie permissions', () => {
  assert.equal(manifest.permissions.includes('history'), false);
  assert.equal(manifest.permissions.includes('cookies'), false);
  assert.equal(manifest.permissions.includes('webRequest'), false);
});
