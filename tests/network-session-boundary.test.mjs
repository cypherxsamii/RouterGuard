import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8');
const boundary = await readFile(new URL('../src/NetworkSessionBoundary.tsx', import.meta.url), 'utf8');

test('workspace mounts the network session boundary for the selected profile and gateway', () => {
  assert.match(app, /NetworkSessionBoundary profileId=\\{selectedProfileId\\} gateway=\\{gateway\\}/);
  assert.match(app, /import NetworkSessionBoundary from '.\\/NetworkSessionBoundary'/);
});

test('profile switching warns before exporting or discarding a non-empty session', () => {
  assert.match(boundary, /Network profile changed/);
  assert.match(boundary, /downloadSession\\(current\\)/);
  assert.match(boundary, /clearActiveNetworkSession\\(localStorage\\)/);
});

test('UI does not claim selected profile proves current Wi-Fi association', () => {
  assert.match(boundary, /does not prove which Wi-Fi\\/SSID/);
});
