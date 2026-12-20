import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
const page=readFileSync(new URL('../src/SecurityReviewPage.tsx',import.meta.url),'utf8');
const worker=readFileSync(new URL('../worker/src/index.ts',import.meta.url),'utf8');
const migration=readFileSync(new URL('../worker/migrations/0007_account_security_events.sql',import.meta.url),'utf8');

test('Security navigation opens the dedicated review workspace for every plan',()=>{
 assert.ok(app.includes("active==='Security'?<SecurityReviewPage profileId={selectedProfileId} plan={currentPlan} mfaEnabled={accountUser?.twoFactorEnabled===true}/>"));
});
test('Security checklist is stored locally and scoped to router profile',()=>{
 assert.ok(page.includes("'routerguard-security-review:'+profileId"));
 assert.ok(page.includes("localStorage.setItem(keyFor(profileId),JSON.stringify(next))"));
 assert.ok(page.includes('Select or create a router profile'));
});
test('Security page reports monitoring limitations honestly',()=>{
 assert.ok(page.includes('Router threat monitoring is not connected'));
 assert.ok(page.includes("securityEventFeed:'account-events'"));
 assert.ok(page.includes('Threat detection'));
 assert.ok(page.includes('No threat count is fabricated.'));
});
test('Account security activity uses a verified private API feed',()=>{
 assert.ok(page.includes('/api/security/events?limit=50'));
 assert.ok(page.includes("credentials:'include'"));
 assert.ok(worker.includes('FROM account_security_events WHERE account_id=?'));
 assert.ok(worker.includes('session.user.emailVerified'));
 assert.ok(worker.includes('access?.status === "disabled"'));
 assert.ok(worker.includes('ORDER BY created_at DESC,id DESC LIMIT 100'));
 assert.ok(migration.includes('REFERENCES "user"("id") ON DELETE CASCADE'));
});
test('Export includes review state without router credentials or enforcement claims',()=>{
 assert.ok(page.includes("format:'routerguard-local-security-review'"));
 assert.ok(page.includes("liveThreatDetection:'not-connected'"));
 assert.ok(page.includes('accountSecurityEvents:events'));
 assert.ok(!page.includes('password:'));
});
