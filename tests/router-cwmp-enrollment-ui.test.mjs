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

test('CWMP enrollment requires exact router serial before issuing credentials', () => {\n  assert.ok(component.includes('Router serial number (required for exact device binding)'));\n  assert.ok(component.includes('required maxLength={160}'));\n  assert.ok(component.includes('!serialNumber.trim()'));\n});\n\ntest('CWMP UI never presents router control as authorized', () => {
  assert.ok(component.includes('Router control: Not authorized'));
  assert.ok(component.includes('Read-only DeviceInfo complete'));
});
