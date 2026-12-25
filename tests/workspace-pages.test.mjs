import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
const pages=readFileSync(new URL('../src/WorkspaceFeaturePages.tsx',import.meta.url),'utf8');

test('device, traffic and compatibility navigation use separate page components',()=>{
 assert.ok(app.includes('<DevicesPage gateway={gateway} profileId={selectedProfileId}'));
 assert.ok(app.includes('<TrafficPage profileId={selectedProfileId}'));
 assert.ok(app.includes("active==='Router compatibility'?<CompatibilityPage router={router} capabilities={caps} plan={currentPlan==='pro'?'pro':currentPlan==='advanced'?'advanced':'basic'}/>"));
});

test('device and traffic pages do not invent telemetry when no router adapter is verified',()=>{
 assert.ok(pages.includes('Router web interface'));
 assert.ok(!pages.includes('No verified device inventory'));
 assert.ok(!pages.includes('Traffic telemetry is not available'));
 assert.ok(!pages.includes('Selected range: {range}'));
});

test('compatibility report exports only router identity and capability data',()=>{
 assert.ok(pages.includes("format:'routerguard-compatibility-report'"));
 assert.ok(pages.includes('router:{manufacturer:router.manufacturer'));
 assert.ok(pages.includes('capabilities'));
 assert.ok(pages.includes('never passwords or credentials'));
});

test('device and traffic workspaces render authenticated CWMP snapshots for the selected profile',()=>{
 const telemetry=readFileSync(new URL('../src/RouterCwmpTelemetry.tsx',import.meta.url),'utf8');
 assert.ok(pages.includes('RouterCwmpTelemetry profileId={profileId} mfaEnabled={mfaEnabled} view="devices"'));
 assert.ok(pages.includes('RouterCwmpTelemetry profileId={profileId} mfaEnabled={mfaEnabled} view="traffic"'));
 assert.ok(telemetry.includes("credentials:'include'"));
 assert.ok(telemetry.includes('item?.routerProfileId===profileId'));
 assert.ok(telemetry.includes("candidate?.evidence?.channelStatus==='authenticated_fresh'"));
 assert.ok(telemetry.includes('now-informAt<=5*60*1000'));
 assert.ok(telemetry.includes('Telemetry withheld: router identity evidence is not ready'));
 assert.ok(telemetry.includes("item.status==='connected'"));
 assert.ok(telemetry.includes('mfaEnabled'));
 assert.ok(telemetry.includes('connectedHostsJson'));
 assert.ok(telemetry.includes('trafficCountersJson'));
 assert.ok(telemetry.includes('wifiInventoryJson'));
 assert.ok(telemetry.includes('Router ownership and permission to change settings remain unverified'));
 assert.ok(telemetry.includes('function isFreshSnapshot'));
 assert.ok(telemetry.includes('now-time<=10*60*1000'));
 assert.ok(telemetry.includes('hostsFresh?parse'));
 assert.ok(telemetry.includes('trafficFresh?parse'));
 assert.ok(telemetry.includes('wifiFresh?parse'));
 assert.ok(telemetry.includes("setEnrollment(null);setIdentityNotice('');\n  void refresh();"));
 assert.ok(telemetry.includes("catch(e){setEnrollment(null);setIdentityNotice('');setError("));
 assert.ok(telemetry.includes('snapshot is older than 10 minutes')||telemetry.includes('snapshot is older than 10 minutes'));
 assert.ok(!telemetry.includes('block_device'));
 assert.ok(!telemetry.includes('set_qos'));
});
