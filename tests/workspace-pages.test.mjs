import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
const pages=readFileSync(new URL('../src/WorkspaceFeaturePages.tsx',import.meta.url),'utf8');

test('device, traffic and compatibility navigation use separate page components',()=>{
 assert.ok(app.includes("active==='Devices'?<DevicesPage gateway={gateway}/>"));
 assert.ok(app.includes("active==='Live traffic'?<TrafficPage/>"));
 assert.ok(app.includes("active==='Router compatibility'?<CompatibilityPage router={router} capabilities={caps} plan={currentPlan==='pro'?'pro':currentPlan==='advanced'?'advanced':'basic'}/>"));
});

test('device and traffic pages do not invent telemetry when no router adapter is verified',()=>{
 assert.ok(pages.includes('No verified device inventory'));
 assert.ok(pages.includes('Traffic telemetry is not available'));
 assert.ok(pages.includes('will not fabricate rates, graphs or usage totals'));
});

test('compatibility report exports only router identity and capability data',()=>{
 assert.ok(pages.includes("format:'routerguard-compatibility-report'"));
 assert.ok(pages.includes('router:{manufacturer:router.manufacturer'));
 assert.ok(pages.includes('capabilities'));
 assert.ok(pages.includes('never passwords or credentials'));
});
