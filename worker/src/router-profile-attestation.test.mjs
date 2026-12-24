import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { issueRouterProfileAttestation, verifyRouterProfileAttestation } from './router-profile-attestation.mjs';

globalThis.crypto ??= webcrypto;

const secret = 'routerguard-test-signing-secret-at-least-32-characters';
const claims = { uid: 'user_123', pid: 'profile_123', gateway: '192.168.100.1', integrationId: 'huawei-hg8546m' };
const expected = { ...claims };
const now = Date.UTC(2026, 11, 21, 12, 0, 0);

test('profile attestation verifies only for its exact account, profile, gateway and integration', async () => {
  const token = await issueRouterProfileAttestation(claims, secret, now);
  const result = await verifyRouterProfileAttestation(token, secret, expected, now + 1000);
  assert.equal(result.valid, true);
  for (const field of Object.keys(expected)) {
    const mismatch = { ...expected, [field]: expected[field] + '_other' };
    assert.equal((await verifyRouterProfileAttestation(token, secret, mismatch, now + 1000)).valid, false, field);
  }
});

test('profile attestation rejects altered payloads and signatures', async () => {
  const token = await issueRouterProfileAttestation(claims, secret, now);
  const [payload, signature] = token.split('.');
  const alteredPayload = payload.slice(0, -1) + (payload.endsWith('A') ? 'B' : 'A');
  const alteredSignature = signature.slice(0, -1) + (signature.endsWith('A') ? 'B' : 'A');
  assert.equal((await verifyRouterProfileAttestation(alteredPayload + '.' + signature, secret, expected, now)).valid, false);
  assert.equal((await verifyRouterProfileAttestation(payload + '.' + alteredSignature, secret, expected, now)).valid, false);
});

test('profile attestation expires after its bounded lifetime', async () => {
  const token = await issueRouterProfileAttestation(claims, secret, now);
  assert.equal((await verifyRouterProfileAttestation(token, secret, expected, now + 899_000)).valid, true);
  assert.equal((await verifyRouterProfileAttestation(token, secret, expected, now + 900_000)).valid, false);
});

test('profile attestation rejects malformed, oversized and future-issued tokens', async () => {
  assert.equal((await verifyRouterProfileAttestation('not-a-token', secret, expected, now)).valid, false);
  assert.equal((await verifyRouterProfileAttestation('x'.repeat(2049), secret, expected, now)).valid, false);
  const futureToken = await issueRouterProfileAttestation(claims, secret, now + 60_000);
  assert.equal((await verifyRouterProfileAttestation(futureToken, secret, expected, now)).valid, false);
});

test('profile attestation refuses weak signing secrets', async () => {
  await assert.rejects(() => issueRouterProfileAttestation(claims, 'too-short', now), /invalid_signing_secret/);
  assert.equal((await verifyRouterProfileAttestation('bad.token', 'too-short', expected, now)).valid, false);
});

test('issuer rejects missing, extra, inherited and malformed profile claims', async () => {
  await assert.rejects(() => issueRouterProfileAttestation({ ...claims, extra: true }, secret, now), /invalid_profile_claims/);
  await assert.rejects(() => issueRouterProfileAttestation({ ...claims, gateway: '8.8.8.8' }, secret, now), /invalid_profile_claims/);
  await assert.rejects(() => issueRouterProfileAttestation({ ...claims, pid: 'short' }, secret, now), /invalid_profile_claims/);
  const inherited = Object.assign(Object.create({ uid: claims.uid }), {
    pid: claims.pid, gateway: claims.gateway, integrationId: claims.integrationId
  });
  await assert.rejects(() => issueRouterProfileAttestation(inherited, secret, now), /invalid_profile_claims/);
});

test('verifier rejects invalid expected profile bindings without throwing', async () => {
  const token = await issueRouterProfileAttestation(claims, secret, now);
  for (const invalid of [null, [], 'profile', { ...expected, gateway: '127.0.0.1' }, { ...expected, extra: true }]) {
    assert.equal((await verifyRouterProfileAttestation(token, secret, invalid, now)).valid, false);
  }
});

test('verifier rejects non-finite clock values', async () => {
  const token = await issueRouterProfileAttestation(claims, secret, now);
  assert.equal((await verifyRouterProfileAttestation(token, secret, expected, Number.NaN)).valid, false);
  await assert.rejects(() => issueRouterProfileAttestation(claims, secret, Number.NaN), /invalid_profile_claims/);
});


test('issuer rejects accessor, symbol and non-enumerable profile properties without reading accessors', async () => {
  let getterCalled = false;
  const accessor = { ...claims };
  Object.defineProperty(accessor, 'uid', { enumerable: true, get() { getterCalled = true; return claims.uid; } });
  await assert.rejects(() => issueRouterProfileAttestation(accessor, secret, now), /invalid_profile_claims/);
  assert.equal(getterCalled, false);

  const symbolExtra = { ...claims, [Symbol('extra')]: true };
  await assert.rejects(() => issueRouterProfileAttestation(symbolExtra, secret, now), /invalid_profile_claims/);

  const hiddenExtra = { ...claims };
  Object.defineProperty(hiddenExtra, 'hidden', { value: true, enumerable: false });
  await assert.rejects(() => issueRouterProfileAttestation(hiddenExtra, secret, now), /invalid_profile_claims/);
});

test('issuer safely rejects proxies that throw during profile inspection', async () => {
  const hostile = new Proxy({ ...claims }, {
    getPrototypeOf() { throw new Error('blocked'); }
  });
  await assert.rejects(() => issueRouterProfileAttestation(hostile, secret, now), /invalid_profile_claims/);
});

test('profile attestation supports private IPv6 ULA gateway bindings', async () => {
  const ipv6Claims = { ...claims, gateway: 'fd12:3456:789a::1' };
  const token = await issueRouterProfileAttestation(ipv6Claims, secret, now);
  assert.equal((await verifyRouterProfileAttestation(token, secret, ipv6Claims, now + 1000)).valid, true);
  for (const gateway of ['::1', 'fe80::1', '2001:4860:4860::8888', 'fd00::1%eth0', '::ffff:192.168.1.1']) {
    await assert.rejects(() => issueRouterProfileAttestation({ ...claims, gateway }, secret, now), /invalid_profile_claims/);
  }
});
