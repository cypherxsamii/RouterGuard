import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const workerSource = await readFile(new URL('../worker/src/index.ts', import.meta.url), 'utf8');
const routeStart = 'if (url.pathname === "/api/router/profiles/attest"';
const routeEnd = 'if (url.pathname === "/api/router/commands/authorize"';
const route = workerSource.split(routeStart)[1]?.split(routeEnd)[0] ?? '';

test('profile attestation endpoint is a POST-only authenticated account operation', () => {
  assert.notEqual(route, '');
  assert.match(route, /request\.method === "POST"/);
  assert.match(route, /auth\.api\.getSession\(\{ headers: request\.headers \}\)/);
  assert.match(route, /!session\?\.user \|\| !session\.user\.emailVerified/);
  assert.match(route, /account_access_controls/);
  assert.match(route, /access\?\.status === "disabled"/);
});

test('profile attestation rejects malformed request bodies and profile identifiers', () => {
  assert.match(route, /request\.json\(\)/);
  assert.match(route, /!body \|\| typeof body !== "object" \|\| Array\.isArray\(body\)/);
  assert.match(route, /\^\[a-zA-Z0-9_-\]\{8,100\}\$/);
  assert.match(route, /manufacturer\.length < 2/);
  assert.match(route, /model\.length < 2/);
});

test('profile attestation is restricted to RFC1918 private IPv4 gateways', () => {
  assert.match(route, /gateway\.split\("\."\)/);
  assert.match(route, /Number\(octets\[0\]\) === 10/);
  assert.match(route, /Number\(octets\[0\]\) === 172/);
  assert.match(route, /Number\(octets\[1\]\) >= 16/);
  assert.match(route, /Number\(octets\[1\]\) <= 31/);
  assert.match(route, /Number\(octets\[0\]\) === 192/);
  assert.match(route, /Number\(octets\[1\]\) === 168/);
});

test('profile attestation requires a matching registered manufacturer and model', () => {
  assert.match(route, /ROUTER_INTEGRATIONS\.find\(\(item\) => item\.id === integrationId\)/);
  assert.match(route, /integration\.manufacturer\.toLowerCase\(\) !== manufacturer\.toLowerCase\(\)/);
  assert.match(route, /integration\.models\.some/);
  assert.match(route, /No router request was made/);
});

test('attestation account identity comes from the verified session, not request JSON', () => {
  assert.match(route, /uid: session\.user\.id/);
  assert.doesNotMatch(route, /uid:\s*body\./);
  assert.match(route, /pid: profileId/);
  assert.match(route, /gateway,\s*integrationId/);
});

test('attestation response explicitly avoids claiming router identity, ownership or control', () => {
  assert.match(route, /attestationScope: "account_profile_binding"/);
  assert.match(route, /routerIdentity: "not_verified"/);
  assert.match(route, /routerOwnership: "not_verified"/);
  assert.match(route, /routerControl: "not_authorized"/);
});

test('profile attestation endpoint does not proxy or fetch from a local router', () => {
  assert.doesNotMatch(route, /\bfetch\s*\(/);
  assert.doesNotMatch(route, /routerPassword|routerUsername|authorizationHeader|cookieJar/i);
});

test('profile attestation is short-lived and intended for browser-local storage', () => {
  assert.match(route, /expiresIn: 900/);
  assert.match(route, /storage: "browser_local_signed_attestation"/);
});

test('profile attestation rejects non-canonical IPv4 octets before issuing a token', () => {
  assert.match(route, /\^\(0\|\[1-9\]\[0-9\]\{0,2\}\)\$/);
  assert.match(route, /Number\(part\) <= 255/);
  assert.match(route, /let profileAttestation: string/);
  assert.match(route, /could not be safely attested/);
});


test('profile attestation rejects extra request fields rather than silently ignoring them', () => {
  assert.match(route, /const allowedProfileFields = \["routerProfileId", "gateway", "integrationId", "manufacturer", "model"\]/);
  assert.match(route, /const suppliedProfileFields = Object\.keys\(body\)\.sort\(\)/);
  assert.match(route, /suppliedProfileFields\.length !== allowedProfileFields\.length/);
  assert.match(route, /Only routerProfileId, gateway, integrationId, manufacturer and model are accepted/);
});
