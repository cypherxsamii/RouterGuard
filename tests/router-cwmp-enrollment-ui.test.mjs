import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const component = readFileSync(new URL('../src/RouterCwmpEnrollment.tsx', import.meta.url), 'utf8');

test('CWMP enrollment UI consumes the server evidence assessment', () => {
  assert.ok(component.includes("type Evidence={channelStatus:'authenticated_fresh'|'not_ready'"));
  assert.ok(component.includes('evidence?:Evidence'));
  assert.ok(component.includes('active.evidence?.channelStatus'));
  assert.ok(component.includes('active.evidence?.reasons'));
});

test('CWMP UI separates authenticated channel from verified router identity', () => {
  assert.ok(component.includes('CWMP credential authenticated; identity evidence assessed separately'));
  assert.ok(component.includes('Fresh authenticated evidence'));
  assert.ok(component.includes('Not verified / needs attention'));
  assert.ok(component.includes('Router ownership: Not verified'));
});

test('CWMP enrollment requires exact router serial before issuing credentials', () => {
  assert.ok(component.includes('Router serial number (required for exact device binding)'));
  assert.ok(component.includes('required maxLength={160}'));
  assert.ok(component.includes('!serialNumber.trim()'));
});

test('CWMP credentials require explicit confirmation that ACS settings are editable and customer-controlled', () => {
  assert.ok(component.includes('const [acsEditableConfirmed,setAcsEditableConfirmed]=useState(false)'));
  assert.ok(component.includes('the ACS URL field is editable and this section is under my control'));
  assert.ok(component.includes('!acsEditableConfirmed'));
  assert.ok(component.includes('disabled={busy||!confirmed||!acsEditableConfirmed||!serialNumber.trim()||huaweiConnectionRequestRequired}'));
  assert.ok(component.includes('setAcsEditableConfirmed(false)'));
});

test('CWMP UI never presents router control as authorized', () => {
  assert.ok(component.includes('Router control: Not authorized'));
  assert.ok(component.includes('Read-only DeviceInfo complete'));
});

test('CWMP enrollment UI explains the bounded TR-098 to TR-181 fallback', () => {
  assert.ok(component.includes('legacy TR-098 data model'));
  assert.ok(component.includes('one TR-181 Device data-model fallback'));
  assert.ok(component.includes('identity response is incomplete or unsupported'));
});

test('CWMP UI explains queued, awaiting and fallback RPC progress', () => {
  assert.ok(component.includes("rpcState:'idle'|'queued'|'awaiting_response'"));
  assert.ok(component.includes('Request queued; waiting for the router to poll the ACS.'));
  assert.ok(component.includes('Waiting for the TR-098 DeviceInfo response.'));
  assert.ok(component.includes('Waiting for the TR-181 DeviceInfo response.'));
  assert.ok(component.includes('active.rpcStartedAt'));
});

test('one-time CWMP credentials are cleared and hidden when MFA or the selected router profile changes', () => {
  assert.ok(component.includes('routerProfileId:string'));
  assert.ok(component.includes('setIssued({id:data.enrollment.id,routerProfileId:profileId'));
  assert.ok(component.includes('issued.routerProfileId===profileId'));
  assert.ok(component.includes("if(!mfaEnabled){setEnrollments([]);setIssued(null);setSerialNumber('');setConfirmed(false);setAcsEditableConfirmed(false);setStatusError('');return;}"));
  assert.ok(component.includes('[profileId,manufacturer,model]'));
});

test('CWMP enrollment status failures are surfaced instead of silently appearing empty', () => {
  assert.ok(component.includes("response.status===401"));
  assert.ok(component.includes("response.status===403"));
  assert.ok(component.includes('Router connection status could not be refreshed.'));
  assert.ok(component.includes('Router connection status could not be reached.'));
  assert.ok(component.includes('Router connection status returned an invalid response.'));
  assert.equal(component.includes('}catch{}'), false);
});

test('CWMP status errors clear on successful recovery without overwriting action feedback', () => {
  assert.ok(component.includes("const [statusError,setStatusError]=useState('')"));
  assert.ok(component.includes("setEnrollments(data.enrollments as Enrollment[]);\n   setStatusError('');"));
  assert.ok(component.includes("setMessage('Copied.')"));
  assert.ok(component.includes("{statusError&&<p role=\"alert\""));
});

test('CWMP status polling pauses in hidden tabs and refreshes when the tab becomes visible', () => {
  assert.ok(component.includes("document.visibilityState==='visible'"));
  assert.ok(component.includes("document.addEventListener('visibilitychange',refreshWhenVisible)"));
  assert.ok(component.includes("document.removeEventListener('visibilitychange',refreshWhenVisible)"));
  assert.ok(component.includes("},30000)"));
  assert.equal(component.includes("},15000)"), false);
});

test('CWMP status failures clear stale enrollment data and invalidate credentials when access is denied', () => {
  assert.ok(component.includes("if(response.status===401){setEnrollments([]);setIssued(null);"));
  assert.ok(component.includes("else if(response.status===403){setEnrollments([]);setIssued(null);"));
  assert.ok(component.includes("else{setEnrollments([]);setStatusError(serverMessage||'Router connection status could not be refreshed. Try again shortly.');}"));
  assert.ok(component.includes("if(!Array.isArray(data.enrollments)){\n    setEnrollments([]);"));
  assert.ok(component.includes("}catch{\n   setEnrollments([]);"));
});

test('CWMP UI identifies the TR-098 LAN interface used for a connected-device snapshot',()=>{
 assert.ok(component.includes('interfaceIndex?:number'));
 assert.ok(component.includes('TR-098 LAN interface: {inventory.interfaceIndex}'));
});

 
test('traffic trend charts preserve gaps between unavailable or reset samples',()=>{
 assert.ok(component.includes('const segments:string[][]=[];'));
 assert.ok(component.includes('if(segment.length>=2)segments.push(segment);'));
 assert.ok(component.includes("uploadPoints.map((points,index)=><polyline"));
 assert.ok(component.includes("downloadPoints.map((points,index)=><polyline"));
 assert.ok(component.includes('uploadPoints.length||downloadPoints.length'));
});

test('traffic trend accepts decimal digit strings for rate plotting',()=>{
 assert.ok(component.includes("if(typeof raw!=='string'||!/^"));
 assert.ok(component.includes(".test(raw))return null;"));
});

test('local CWMP history merges out-of-order samples by timestamp and keeps the newest window',()=>{
 assert.ok(component.includes('const mergedSamples=[...samples.filter(existing=>existing.observedAt!==sample.observedAt),sample]'));
 assert.ok(component.includes('.sort((left,right)=>Date.parse(left.observedAt)-Date.parse(right.observedAt));'));
 assert.ok(component.includes('history[enrollment.id]=mergedSamples.slice(-288);'));
});


test('traffic trends do not combine different interfaces that reuse the same index',()=>{
 assert.ok(component.includes("function trafficLinePoints(samples:TrafficHistorySample[],interfaceIndex:number,interfaceName:string,field:"));
 assert.ok(component.includes('if(!interfaceName.trim())return [];'));
 assert.ok(component.includes('sample.interfaces.find(entry=>entry.index===interfaceIndex&&entry.name===interfaceName)'));
 assert.ok(component.includes("trafficLinePoints(trafficHistorySamples,item.index,item.name,'txBytesPerSecond')"));
 assert.ok(component.includes("trafficLinePoints(trafficHistorySamples,item.index,item.name,'rxBytesPerSecond')"));
});


test('traffic chart metadata excludes blank and ambiguous interface identities',()=>{
 assert.ok(component.includes("typeof item.name==='string'&&item.name.trim()"));
 assert.ok(component.includes('const indexCounts=new Map<number,number>();'));
 assert.ok(component.includes('const nameCounts=new Map<string,number>();'));
 assert.ok(component.includes('indexCounts.get(item.index)===1&&nameCounts.get(item.name)===1'));
});


test('traffic trends break continuity when browser polling leaves a long sampling gap',()=>{
 assert.ok(component.includes('const MAX_TRAFFIC_CHART_GAP_MS=2*60*1000;'));
 assert.ok(component.includes('let previousTimestamp:number|null=null;'));
 assert.ok(component.includes('timestamp-previousTimestamp>MAX_TRAFFIC_CHART_GAP_MS'));
 assert.ok(component.includes('previousTimestamp=null;'));
 assert.ok(component.includes('const validTimestamps=timestamps.filter(Number.isFinite);'));
});


test('Huawei onboarding separates private backup recovery from ACS credential setup',()=>{
 assert.ok(component.includes('Backup and connection are separate.'));
 assert.ok(component.includes('it is not an ACS credential'));
 assert.ok(component.includes('RouterGuard will not restore or apply it'));
 assert.ok(component.includes('use the ACS credentials generated below'));
 assert.ok(component.includes('The backup itself cannot connect the router.'));
});


test('CWMP enrollment distinguishes ACS credentials from unsupported Connection Request credentials',()=>{
 assert.ok(component.includes('Connection Request fields are different.'));
 assert.ok(component.includes('does not generate Connection Request username/password'));
 assert.ok(component.includes('Do not copy the ACS credentials into those fields or invent values.'));
 assert.ok(component.includes('If this router requires Connection Request values before Apply, stop'));
});


test('HS8145C5 enrollment pauses when its observed router form requires unsupported Connection Request credentials',()=>{
 assert.ok(component.includes("const huaweiConnectionRequestRequired=manufacturer.trim().toLowerCase()==='huawei'&&model.trim().toLowerCase().includes('hs8145c5')"));
 assert.ok(component.includes('This HS8145C5 TR-069 page marks both Connection Request fields as required.'));
 assert.ok(component.includes('enrollment is paused for this model'));
 assert.ok(component.includes('||huaweiConnectionRequestRequired}'));
 assert.ok(component.includes('Do not Apply partial settings or reuse the ACS credentials'));
});
