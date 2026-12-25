import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const admin = await readFile(new URL('../src/AdminPanel.tsx', import.meta.url), 'utf8');
const worker = await readFile(new URL('../worker/src/index.ts', import.meta.url), 'utf8');

test('campaign UI excludes disabled accounts from all and selected recipient lists', () => {
  assert.ok(admin.includes("users.filter(user=>user.emailVerified&&user.status!=='disabled')"));
  assert.equal(admin.includes('users.filter(user=>user.emailVerified)'), false);
});

test('campaign send-all query excludes disabled non-admin accounts server-side', () => {
  const sendAll = worker.match(/SELECT lower\\(u\\.email\\) AS email FROM user u LEFT JOIN account_access_controls c ON c\\.account_id=u\\.id WHERE u\\.emailVerified=1[^"]+/)?.[0] ?? '';
  assert.ok(sendAll.includes("COALESCE(c.status,'active') <> 'disabled'"));
  assert.ok(sendAll.includes("COALESCE(u.role,'user') <> 'admin'"));
});

test('selected campaign recipients are revalidated against active account access', () => {
  const selected = worker.match(/SELECT lower\\(u\\.email\\) AS email FROM user u LEFT JOIN account_access_controls c ON c\\.account_id=u\\.id WHERE u\\.emailVerified=1[^"]+/)?.[0] ?? '';
  assert.ok(selected.includes("COALESCE(c.status,'active') <> 'disabled'"));
  assert.ok(selected.includes('lower(u.email) IN ('));
});
