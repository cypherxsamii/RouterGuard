import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const mobile = await readFile(new URL('../docs/MOBILE_BROWSER_ROUTER_ACCESS.md', import.meta.url), 'utf8');
const architecture = await readFile(new URL('../docs/UNIVERSAL_ROUTER_CONNECTION_ARCHITECTURE.md', import.meta.url), 'utf8');

test('mobile browsers use direct router access, router-initiated management or limited portal mode', () => {
  assert.match(mobile, /Mode A — direct mobile browser to router/);
  assert.match(mobile, /Mode B — router-initiated cloud management/);
  assert.match(mobile, /Mode C — limited portal mode/);
});

test('mobile router access never requires a PC agent, extension, localhost bridge or relay', () => {
  assert.match(mobile, /without requiring a desktop Chrome extension, PC application, localhost service, native-messaging host, pairing bridge or middle-PC relay/);
  assert.match(mobile, /Do not silently fall back to an unapproved agent, extension, local bridge or cloud relay/);
  assert.doesNotMatch(mobile, /optional paired PC agent as local bridge/);
  assert.doesNotMatch(mobile, /pairing QR\/code/);
});

test('mobile ownership remains separate from account login and browser storage', () => {
  assert.match(mobile, /discovery context, not ownership proof/);
  assert.match(mobile, /fresh router-authenticated challenge/);
  assert.match(mobile, /separate, revocable and expiring/);
});

test('mobile mode never promises universal control when browser or router support is absent', () => {
  assert.match(architecture, /Mobile browser/);
  assert.match(architecture, /live router control is unavailable/);
  assert.match(architecture, /no PC agent, localhost bridge, extension pairing or middle-PC relay fallback/);
});
