import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const assistant=readFileSync(new URL('../src/RouterConnectionAssistant.tsx',import.meta.url),'utf8');

test('router preflight uses the authenticated backend endpoint without sending router credentials',()=>{
  assert.ok(assistant.includes("fetch(API_BASE+'/api/router/commands/authorize'"));
  assert.ok(assistant.includes("credentials:'include'"));
  assert.ok(assistant.includes("action:'read_status'"));
  assert.ok(assistant.includes('ownerConfirmed:false'));
  assert.ok(assistant.includes('integrationForRouter(router)'));
  assert.ok(!assistant.includes('Authorization:'));
  assert.ok(!assistant.includes('password:'));
});

test('preflight reports backend denial and never claims to execute a router command',()=>{
  assert.ok(assistant.includes('Backend authorization preflight'));
  assert.ok(assistant.includes('No router request was made.'));
  assert.ok(assistant.includes('This is not a live router connection'));
  assert.ok(assistant.includes('Policy passed — router not connected'));
});

test('router assistant delegates integration matching to the shared adapter registry',()=>{
  assert.ok(assistant.includes("import {assessCapabilities,identifyAdapter} from './adapters/registry'"));
  assert.ok(assistant.includes("const id=identifyAdapter(router).id;return id==='generic'?'':id;"));
  assert.ok(!assistant.includes("router.manufacturer.trim().toLowerCase()==='huawei'"));
});
