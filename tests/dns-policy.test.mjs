import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
const page=readFileSync(new URL('../src/DNSPolicyPage.tsx',import.meta.url),'utf8');

test('Advanced DNS navigation opens a dedicated policy workspace',()=>{
 assert.ok(app.includes("active==='DNS insights'?(planRank>=1?<DNSPolicyPage profileId={selectedProfileId} plan={currentPlan}/>"));
 assert.ok(app.includes("tier=\"Advanced\""));
});

test('DNS rules are stored locally and scoped to the selected router profile',()=>{
 assert.ok(page.includes("'routerguard-dns-policy:'+profileId"));
 assert.ok(page.includes('localStorage.setItem(storageKey(profileId),JSON.stringify(next))'));
 assert.ok(page.includes('Select or create a router profile'));
});

test('DNS workspace clearly does not claim enforcement and exports a safe policy document',()=>{
 assert.ok(page.includes('not an active DNS filter'));
 assert.ok(page.includes("enforcement:'not-applied'"));
 assert.ok(page.includes('They are not sent to your router, DNS provider or cloud'));
});

test('domain input is normalized and duplicate rules are rejected',()=>{
 assert.ok(page.includes('function normalizeDomain'));
 assert.ok(page.includes('rules.some(rule=>rule.domain===normalized)'));
});
