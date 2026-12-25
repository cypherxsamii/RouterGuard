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

test('CWMP router quota comes from the same highest-priority active key as the effective account plan',()=>{
 const enrollment=worker.split('if (url.pathname === "/api/router/cwmp/enrollments" && request.method === "POST")')[1]?.split('if (url.pathname === "/api/router/cwmp/enrollments/revoke"')[0]??'';
 const entitlement=worker.split('if (url.pathname === "/api/account/entitlement" && request.method === "GET")')[1]??'';
 const expected="ORDER BY CASE k.plan WHEN 'pro' THEN 2 WHEN 'advanced' THEN 1 ELSE 0 END DESC, k.expires_at DESC LIMIT 1";
 assert.ok(enrollment.includes(expected));
 assert.ok(entitlement.includes(expected));
});

test('Plans & Access broadcasts only the normalized server-authoritative effective plan',()=>{
 const refresh=plan.slice(plan.indexOf('async function refresh()'),plan.indexOf('useEffect(()=>{void refresh();},[])'));
 assert.ok(refresh.includes("const rawPlan=String(data.plan||'basic').toLowerCase()"));
 assert.ok(refresh.includes("const effectivePlan=rawPlan==='advanced'||rawPlan==='pro'?rawPlan:'basic'"));
 assert.ok(refresh.includes("detail:{plan:effectivePlan}"));
 assert.ok(refresh.includes('return effectivePlan'));
});

test('redeeming a lower-tier key cannot overwrite a higher effective account plan',()=>{
 const redeem=plan.slice(plan.indexOf('async function redeem('),plan.indexOf('const [requestTier'));
 assert.ok(redeem.includes('const effectivePlan=await refresh()'));
 assert.ok(redeem.includes('Your ${effectivePlan.toUpperCase()} plan is active.'));
 assert.ok(!redeem.includes('detail:{plan:String(data.plan'));
 assert.ok(redeem.includes('account plan could not be refreshed'));
});


test('router credentials are retired deterministically when the effective plan quota shrinks',()=>{
 const helper=worker.split('async function retireCwmpEnrollmentsOverEntitlement(')[1]?.split('async function recordAdminAudit(')[0]??'';
 for(const value of [
  'ROW_NUMBER() OVER (PARTITION BY r.account_id ORDER BY r.created_at ASC,r.id ASC)',
  "a.deactivated_at IS NULL AND k.status='active' AND k.expires_at>?",
  "CASE k.plan WHEN 'pro' THEN 2 WHEN 'advanced' THEN 1 ELSE 0 END DESC",
  'LIMIT 1),1) AS max_routers',
  'enrollment_rank>max_routers',
  "status='revoked'",
  'rpc_state=\'idle\'', 'rpc_id=NULL', 'device_info_json=NULL',
  'connected_hosts_json=NULL', "connected_hosts_status='not_requested'"
 ]) assert.ok(helper.includes(value),value);
 assert.ok(helper.includes('return result.meta?.changes ?? 0'));
});

test('quota reconciliation runs after key revocation, user deactivation, expiry and before entitlement is returned',()=>{
 assert.ok(worker.includes('await retireCwmpEnrollmentsOverEntitlement(env, nowIso);'));
 assert.ok(worker.includes('await retireCwmpEnrollmentsOverEntitlement(env, now, row.accountId)'));
 assert.ok(worker.includes('await retireCwmpEnrollmentsOverEntitlement(env, now, session.user.id);'));
 assert.ok(worker.includes('await retireCwmpEnrollmentsOverEntitlement(env, now, session.user.id);\n        const entitlement ='));
});

test('CWMP ACS rechecks router quota before accepting another authenticated router poll',()=>{
 const route=worker.split('if (url.pathname === "/api/router/cwmp/acs")')[1]?.split('const auth = createAuth')[0]??'';
 assert.ok(route.includes('account_id:string'));
 assert.ok(route.includes('SELECT id,account_id,secret_hash'));
 assert.ok(route.includes('retireCwmpEnrollmentsOverEntitlement(env, quotaNow, enrollment.account_id)'));
 assert.ok(route.includes('if(!enrollment||!(await verifyCwmpSecret(credentials.password,enrollment.secret_hash)))return await rejectUnauthorized();'));
});

test('activation redemption is idempotent after a committed response is lost',()=>{
 const route=worker.split('if (url.pathname === "/api/activation-keys/redeem" && request.method === "POST")')[1]?.split('if (url.pathname === "/api/activation-keys/deactivate"')[0]??'';
 const existing=route.indexOf('const existing = await env.DB.prepare("SELECT a.id AS activationId');
 const eligibility=route.indexOf('if (key.status !== "active"');
 const reserve=route.indexOf('UPDATE activation_keys SET activation_count=activation_count+1');
 assert.ok(existing>=0,'look up the current account activation');
 assert.ok(eligibility>existing,'return an existing active activation before rejecting a fully used key');
 assert.ok(reserve>eligibility,'reserve a new activation only after the idempotency check');
 assert.ok(route.includes('activationId:existing.activationId'));
 assert.ok(route.includes("k.status='active' AND k.expires_at>?"));
});
