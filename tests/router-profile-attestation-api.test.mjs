import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const workerSource=await readFile(new URL('../worker/src/index.ts',import.meta.url),'utf8');
const uiSource=await readFile(new URL('../src/RouterConnectionAssistant.tsx',import.meta.url),'utf8');

test('profile attestation endpoint requires verified session and account access',()=>{
  const route=workerSource.split('if (url.pathname === "/api/router/profiles/attest"')[1]?.split('if (url.pathname === "/api/router/commands/authorize"')[0]??'';
  assert.match(route,/auth\.api\.getSession/);
  assert.match(route,/emailVerified/);
  assert.match(route,/account_access_controls/);
  assert.match(route,/issueRouterProfileAttestation/);
  assert.match(route,/integration\.models\.some/);
});

test('router command preflight requires an attestation bound to the signed-in account and request',()=>{
  const route=workerSource.split('if (url.pathname === "/api/router/commands/authorize"')[1]?.split('if (url.pathname === "/api/security/events")')[0]??'';
  assert.match(route,/verifyRouterProfileAttestation/);
  assert.match(route,/uid: session\.user\.id/);
  assert.match(route,/pid: typeof body\.routerProfileId/);
  assert.match(route,/profile_attestation_required/);
});

test('browser obtains account-bound profile attestation before command preflight',()=>{
  assert.ok(uiSource.indexOf('/api/router/profiles/attest')<uiSource.indexOf('/api/router/commands/authorize'));
  assert.match(uiSource,/profileAttestation:attestation\.profileAttestation/);
  assert.match(uiSource,/credentials:'include'/);
});
