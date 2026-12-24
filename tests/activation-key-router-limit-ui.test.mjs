import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const accountPanel = await readFile(new URL('../src/ActivationKeyPanel.tsx', import.meta.url), 'utf8');
const adminPanel = await readFile(new URL('../src/AdminPanel.tsx', import.meta.url), 'utf8');

test('user plan panel explains that router allowance counts CWMP enrollments only', () => {
  assert.ok(accountPanel.includes('CWMP router allowance: {maxRouters}'));
  assert.ok(accountPanel.includes('Applies to active/pending CWMP enrollments only'));
});

test('admin key creation and issued-key list label the CWMP-only router limit', () => {
  assert.ok(adminPanel.includes('CWMP router limit<input'));
  assert.ok(adminPanel.includes('Counts active/pending CWMP enrollments, not browser-only profiles.'));
  assert.ok(adminPanel.includes('CWMP router limit: {key.maxRouters??1}'));
});
