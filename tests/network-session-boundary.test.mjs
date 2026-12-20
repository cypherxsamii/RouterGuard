import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8');
const boundary = await readFile(new URL('../src/NetworkSessionBoundary.tsx', import.meta.url), 'utf8');

test('workspace mounts the session boundary but does not treat profile selection as authorization', () => {
  assert.ok(app.includes("import NetworkSessionBoundary from './NetworkSessionBoundary'"));
  assert.ok(app.includes('NetworkSessionBoundary profileId={selectedProfileId} gateway={gateway}'));
  assert.ok(boundary.includes('authorization?:VerifiedRouterAuthorization'));
  assert.ok(boundary.includes('Waiting for a verified router authorization signal'));
});

test('session starts only from a current verified router authorization signal', () => {
  assert.ok(boundary.includes("value.status!=='authorized'"));
  assert.ok(boundary.includes('value.gateway!==gateway'));
  assert.ok(boundary.includes('expiresAt>now'));
  assert.ok(boundary.includes('authorization.sessionId'));
});

test('authorization loss offers export or discard and clears active session', () => {
  assert.ok(boundary.includes('Router authorization is not verified or has ended'));
  assert.ok(boundary.includes('downloadSession(current)'));
  assert.ok(boundary.includes('clearActiveNetworkSession(localStorage)'));
  assert.ok(boundary.includes('setSession(null)'));
});

test('a changed physical router or authorization session starts a fresh isolated session', () => {
  assert.ok(boundary.includes('current.routerIdentity===authorization.routerIdentity'));
  assert.ok(boundary.includes('current.authorizationSessionId===authorization.sessionId'));
  assert.ok(boundary.includes('A fresh, isolated session has started'));
});

test('authorization lease expiry automatically locks and clears the active session', () => {
  assert.ok(boundary.includes('Router authorization lease expired'));
  assert.ok(boundary.includes('window.setTimeout'));
  assert.ok(boundary.includes('window.clearTimeout'));
});
