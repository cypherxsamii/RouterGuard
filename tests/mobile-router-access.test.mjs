import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const mobile = await readFile(new URL('../docs/MOBILE_BROWSER_ROUTER_ACCESS.md', import.meta.url), 'utf8');
const architecture = await readFile(new URL('../docs/UNIVERSAL_ROUTER_CONNECTION_ARCHITECTURE.md', import.meta.url), 'utf8');

test('mobile browsers have direct, paired-agent and limited connection modes', () => {
  assert.match(mobile, /Mode A — direct mobile browser to router/);
  assert.match(mobile, /Mode B — optional paired PC agent as local bridge/);
  assert.match(mobile, /Mode C — no extension and no agent/);
});

test('agent replacement does not erase account-level router ownership', () => {
  assert.match(mobile, /must not delete the user's existing RouterGuard account, plan, router profile, or valid router ownership record/);
  assert.match(mobile, /separate revocable device credential/);
  assert.match(mobile, /fresh router-side challenge/);
});

test('mobile local bridge requires explicit authenticated pairing and strict origin checks', () => {
  assert.match(mobile, /short-lived, single-use pairing QR\/code/);
  assert.match(mobile, /strict origin validation/);
  assert.match(mobile, /must not expose an unauthenticated HTTP listener/);
});

test('mobile mode never promises universal control when browser or router support is absent', () => {
  assert.match(architecture, /Mobile browser/);
  assert.match(architecture, /live router control is unavailable/);
  assert.match(architecture, /Some mobile browsers or OS versions may block the local secure channel/);
});
