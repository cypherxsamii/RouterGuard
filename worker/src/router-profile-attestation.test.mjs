import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {issueRouterProfileAttestation,verifyRouterProfileAttestation} from './router-profile-attestation.mjs';

globalThis.crypto ??= webcrypto;

const secret='routerguard-test-signing-secret-at-least-32-characters';
const claims={uid:'user_123',pid:'profile_123',gateway:'192.168.100.1',integrationId:'huawei-hg8546m'};
const expected={...claims};
const now=Date.UTC(2026,11,21,12,0,0);

test('profile attestation verifies only for its exact account, profile, gateway and integration',async()=>{
  const token=await issueRouterProfileAttestation(claims,secret,now);
  const result=await verifyRouterProfileAttestation(token,secret,expected,now+1000);
  assert.equal(result.valid,true);
  for(const field of Object.keys(expected)){
    const mismatch={...expected,[field]:expected[field]+'_other'};
    assert.equal((await verifyRouterProfileAttestation(token,secret,mismatch,now+1000)).valid,false,field);
  }
});

test('profile attestation rejects altered payloads and signatures',async()=>{
  const token=await issueRouterProfileAttestation(claims,secret,now);
  const [payload,signature]=token.split('.');
  const alteredPayload=payload.slice(0,-1)+(payload.endsWith('A')?'B':'A');
  const alteredSignature=signature.slice(0,-1)+(signature.endsWith('A')?'B':'A');
  assert.equal((await verifyRouterProfileAttestation(alteredPayload+'.'+signature,secret,expected,now)).valid,false);
  assert.equal((await verifyRouterProfileAttestation(payload+'.'+alteredSignature,secret,expected,now)).valid,false);
});

test('profile attestation expires after its bounded lifetime',async()=>{
  const token=await issueRouterProfileAttestation(claims,secret,now);
  assert.equal((await verifyRouterProfileAttestation(token,secret,expected,now+899_000)).valid,true);
  assert.equal((await verifyRouterProfileAttestation(token,secret,expected,now+900_000)).valid,false);
});

test('profile attestation rejects malformed, oversized and future-issued tokens',async()=>{
  assert.equal((await verifyRouterProfileAttestation('not-a-token',secret,expected,now)).valid,false);
  assert.equal((await verifyRouterProfileAttestation('x'.repeat(2049),secret,expected,now)).valid,false);
  const futureToken=await issueRouterProfileAttestation(claims,secret,now+60_000);
  assert.equal((await verifyRouterProfileAttestation(futureToken,secret,expected,now)).valid,false);
});

test('profile attestation refuses weak signing secrets',async()=>{
  await assert.rejects(()=>issueRouterProfileAttestation(claims,'too-short',now),/invalid_signing_secret/);
});
