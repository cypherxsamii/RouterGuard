import test from 'node:test';
import assert from 'node:assert/strict';
import { issueRouterProfileAttestation, verifyRouterProfileAttestation } from '../worker/src/router-profile-attestation.mjs';

const secret='routerguard-test-secret-with-more-than-32-characters';
const claims={uid:'user_12345678',pid:'router_12345678',gateway:'192.168.1.1',integrationId:'huawei-hg8546m'};

test('issues a short-lived signed attestation for the authenticated account and local profile',async()=>{
  const token=await issueRouterProfileAttestation(claims,secret,1_800_000_000_000);
  const result=await verifyRouterProfileAttestation(token,secret,claims,1_800_000_001_000);
  assert.equal(result.valid,true);
  assert.equal(result.claims?.uid,claims.uid);
  assert.equal(result.claims?.exp,1_800_000_900);
});

test('rejects profile attestations belonging to another account or profile',async()=>{
  const token=await issueRouterProfileAttestation(claims,secret,1_800_000_000_000);
  assert.equal((await verifyRouterProfileAttestation(token,secret,{...claims,uid:'other_user_123'},1_800_000_001_000)).valid,false);
  assert.equal((await verifyRouterProfileAttestation(token,secret,{...claims,pid:'other_router_123'},1_800_000_001_000)).valid,false);
});

test('rejects expired, modified and malformed attestations',async()=>{
  const token=await issueRouterProfileAttestation(claims,secret,1_800_000_000_000);
  assert.equal((await verifyRouterProfileAttestation(token,secret,claims,1_800_001_000_000)).valid,false);
  assert.equal((await verifyRouterProfileAttestation(token+'x',secret,claims,1_800_000_001_000)).valid,false);
  assert.equal((await verifyRouterProfileAttestation('bad.token.extra',secret,claims)).valid,false);
});

test('requires a strong server signing secret',async()=>{
  await assert.rejects(()=>issueRouterProfileAttestation(claims,'short'));
});
