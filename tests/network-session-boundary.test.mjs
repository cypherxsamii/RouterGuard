import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8');
const boundary = await readFile(new URL('../src/NetworkSessionBoundary.tsx', import.meta.url), 'utf8');

test('workspace mounts the network session boundary for the selected profile and gateway', () => {
  assert.ok(app.includes("import NetworkSessionBoundary from './NetworkSessionBoundary'"));
  assert.ok(app.includes('NetworkSessionBoundary profileId={selectedProfileId} gateway={gateway}'));
});

test('profile switching warns before exporting or discarding a non-empty session', () => {
  assert.ok(boundary.includes('Network profile changed'));
  assert.ok(boundary.includes('downloadSession(current)'));
  assert.ok(boundary.includes('clearActiveNetworkSession(localStorage)'));
});

test('UI does not claim selected profile proves current Wi-Fi association', () => {
  assert.ok(boundary.includes('does not prove which Wi-Fi/SSID'));
});
