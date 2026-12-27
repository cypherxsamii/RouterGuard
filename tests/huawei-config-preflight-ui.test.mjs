import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const component=readFileSync(new URL('../src/HuaweiConfigPreflight.tsx',import.meta.url),'utf8');

test('Huawei backup preflight gives a safe next step when CWMP is disabled or unknown',()=>{
 assert.ok(component.includes("result.cwmp!=='enabled'"));
 assert.ok(component.includes('Stop before changing router settings.'));
 assert.ok(component.includes('Ask the ISP or router administrator whether customer-managed TR-069 is permitted.'));
 assert.ok(component.includes('Do not enable CWMP or replace a provider-managed ACS address without explicit authorization.'));
});

test('Huawei backup preflight explains the blank ACS URL blocker without auto-changing router settings',()=>{
 assert.ok(component.includes('!result.acsUrlConfigured'));
 assert.ok(component.includes('The ACS address is missing from this backup.'));
 assert.ok(component.includes('Do not enter a new ACS address until you have confirmed the field is customer-controlled'));
});

test('Huawei backup preflight explains disabled Periodic Inform and the authorization boundary',()=>{
 assert.ok(component.includes("result.periodicInform!=='enabled'"));
 assert.ok(component.includes('Periodic Inform is not enabled in this backup.'));
 assert.ok(component.includes('whether the router is allowed to initiate scheduled ACS contact'));
});

test('Huawei backup preflight blocks unsafe assumptions when Connection Request credentials are absent',()=>{
 assert.ok(component.includes('!result.connectionRequestCredentialsConfigured'));
 assert.ok(component.includes('Connection Request credentials are not both present in this backup.'));
 assert.ok(component.includes('Some router firmware requires these separate ACS-to-router callback credentials'));
 assert.ok(component.includes('Do not invent values or reuse ACS login credentials.'));
 assert.ok(component.includes('if they are required, stop and leave the settings unchanged.'));
});

test('Huawei backup preflight requires private backup retention and service rollback review',()=>{
 assert.ok(component.includes('preserve the original backup privately'));
 assert.ok(component.includes('internet, voice, TV, firmware updates and ISP remote support'));
 assert.ok(component.includes('If rollback or service impact is unclear, stop.'));
});
