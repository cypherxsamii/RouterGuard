import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const plan=readFileSync(new URL('../src/PlanCenter.tsx',import.meta.url),'utf8');
const worker=readFileSync(new URL('../worker/src/index.ts',import.meta.url),'utf8');

test('Plans & Access submits activation keys to the authenticated redemption endpoint',()=>{
 assert.ok(plan.includes("fetch(API+'/api/activation-keys/redeem'"));
 assert.ok(plan.includes("credentials:'include'"));
 assert.ok(plan.includes("body:JSON.stringify({key:normalized})"));
 assert.ok(plan.includes('/^RG-[A-F0-9]{48}$/'));
});

test('successful activation refreshes the server-authoritative entitlement',()=>{
 assert.ok(plan.includes("await refresh()"));
 assert.ok(plan.includes("routerguard:entitlement-updated"));
 assert.ok(worker.includes('if (url.pathname === "/api/account/entitlement" && request.method === "GET")'));
});

test('worker validates activation key format and server-side eligibility',()=>{
 assert.ok(worker.includes('if (!/^RG-[A-F0-9]{48}$/.test(rawKey))'));
 assert.ok(worker.includes("status='active' AND expires_at>? AND activation_count<max_activations"));
 assert.ok(worker.includes('Verify your email before using activation keys'));
});
