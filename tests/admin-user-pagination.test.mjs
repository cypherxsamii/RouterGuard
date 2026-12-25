import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const worker = await readFile(new URL('../worker/src/index.ts', import.meta.url), 'utf8');
const admin = await readFile(new URL('../src/AdminPanel.tsx', import.meta.url), 'utf8');

test('admin user endpoint validates offsets and returns bounded 200-row pages with hasMore', () => {
  const route = worker.split('if (adminAccountRoute && url.pathname === "/api/admin/users" && request.method === "GET")')[1]?.split('const accountAccessParts')[0] ?? '';
  assert.ok(route.includes('Number.isSafeInteger(parsedOffset)'));
  assert.ok(route.includes('parsedOffset < 0 || parsedOffset > 1000000'));
  assert.ok(route.includes('LIMIT 201 OFFSET ?'));
  assert.ok(route.includes('.bind(parsedOffset).all()'));
  assert.ok(route.includes('page.slice(0, 200)'));
  assert.ok(route.includes('hasMore: page.length > 200'));
  assert.ok(route.includes('totalAccounts: Number(counts?.totalAccounts ?? 0)'));
  assert.ok(route.includes('totalVerifiedAccounts: Number(counts?.totalVerifiedAccounts ?? 0)'));
});

test('admin user pagination remains behind the existing verified MFA admin gate', () => {
  const gate = worker.slice(worker.indexOf('const adminKeyRoute'), worker.indexOf('const userKeyRoute'));
  assert.ok(gate.includes('adminAccountRoute'));
  assert.ok(worker.includes('(!account.emailVerified || account.role !== "admin" || !account.twoFactorEnabled)'));
});

test('admin panel appends additional user pages without replacing prior users or duplicating IDs', () => {
  assert.ok(admin.includes("request('/api/admin/users?offset='+offset)"));
  assert.ok(admin.includes('setUsers(current=>append?[...current,...nextUsers.filter((user:UserRow)=>!current.some(existing=>existing.id===user.id))]:nextUsers)'));
  assert.ok(admin.includes('setUsersHasMore(data.hasMore===true)'));
  assert.ok(admin.includes('setTotalAccounts(Number.isFinite(data.totalAccounts)?data.totalAccounts:0)'));
  assert.ok(admin.includes('setTotalVerifiedAccounts(Number.isFinite(data.totalVerifiedAccounts)?data.totalVerifiedAccounts:0)'));
  assert.ok(admin.includes('Verified user accounts ({totalVerifiedAccounts} total'));
  assert.ok(admin.includes('Account access controls ({totalAccounts} total'));
  assert.ok(admin.includes("onClick={()=>void loadUsers(true)}"));
  assert.ok(admin.includes('Load more users'));
  assert.ok(admin.includes('Load more accounts'));
  assert.ok(admin.includes("recipientMode==='all'&&totalVerifiedAccounts>MAX_CAMPAIGN_RECIPIENTS"));
  assert.ok(admin.includes('Load account pages and select up to '+"'+MAX_CAMPAIGN_RECIPIENTS+'"+' recipients'));
  assert.ok(admin.includes("totalVerifiedAccounts===0||totalVerifiedAccounts>MAX_CAMPAIGN_RECIPIENTS"));
});
