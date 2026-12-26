import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const worker = await readFile(new URL('../worker/src/index.ts', import.meta.url), 'utf8');
const admin = await readFile(new URL('../src/AdminPanel.tsx', import.meta.url), 'utf8');

test('admin audit history endpoint requires a verified admin session and TOTP MFA', () => {
  assert.ok(worker.includes('const adminAuditRoute = url.pathname === "/api/admin/audit-events"'));
  assert.ok(worker.includes('adminCampaignRoute || adminAuditRoute || userKeyRoute'));
  assert.ok(worker.includes('adminCampaignRoute || adminAuditRoute) && (!account.emailVerified || account.role !== "admin" || !account.twoFactorEnabled)'));
  const route = worker.split('if (adminAuditRoute && request.method === "GET")')[1]?.split('if (supportRequestRoute && request.method === "POST")')[0] ?? '';
  assert.ok(route.includes('FROM admin_audit_events'));
  assert.ok(route.includes('ORDER BY e.created_at DESC,e.id DESC LIMIT 100'));
});

test('activation-key creation, revocation and reopening write audit metadata without raw keys', () => {
  assert.ok(worker.includes('"activation_key_created", id, null, { plan: String(plan), expiresAt, maxActivations, maxRouters }'));
  assert.ok(worker.includes('"activation_key_revoked", keyId, reason, {}'));
  assert.ok(worker.includes('"activation_key_reopened", keyId, null, { expiresAt: key.expiresAt'));
  assert.ok(worker.includes('INSERT INTO admin_audit_events'));
  assert.ok(worker.includes('DELETE FROM admin_audit_events WHERE id NOT IN (SELECT id FROM admin_audit_events ORDER BY created_at DESC,id DESC LIMIT 1000)'));
  assert.equal(worker.includes('"activation_key_created", id, rawKey'), false);
});

test('account access changes are recorded in the admin audit history', () => {
  assert.ok(worker.includes('action === "disable" ? "account_disabled" : "account_enabled"'));
  assert.ok(worker.includes('targetId, reason, { status: action === "disable" ? "disabled" : "active" }'));
});

test('admin panel loads and displays recent audit events with a manual refresh control', () => {
  assert.ok(admin.includes("request('/api/admin/audit-events')"));
  assert.ok(admin.includes('Admin action history'));
  assert.ok(admin.includes('Refresh history'));
  assert.ok(admin.includes("event.action.replaceAll('_',' ').toUpperCase()"));
  assert.ok(admin.includes('Raw activation keys, passwords and router credentials are never included.'));
});

test('admin email test and campaign delivery outcomes are audited without recipient addresses', () => {
  assert.ok(worker.includes('"admin_email_test_sent", null, null, { status: "accepted", recipientCount: 1 }'));
  assert.ok(worker.includes('"campaign_delivery_attempted", body.requestId, null, {'));
  assert.ok(worker.includes('sent, failed, recipientCount: results.length, deliveryStatus: failed ? "partial" : "accepted"'));
  assert.equal(worker.includes('"campaign_delivery_attempted", body.requestId, recipients'), false);
});

test('admin panel refreshes the audit feed after each successful audited action', () => {
  for (const fragment of [
    'await loadAudit();',
    'await Promise.all([load(),loadAudit()]);',
    'await Promise.all([loadUsers(),loadAudit()]);'
  ]) assert.ok(admin.includes(fragment), fragment);
});


test('campaign retry prepares a fresh idempotency key and targets only failed recipients', () => {
  const retry = admin.split('async function retryFailedCampaign()')[1]?.split('async function create()')[0] ?? '';
  assert.ok(retry.includes("getRetryableCampaignRecipients(campaignResults)"));
  assert.ok(retry.includes('crypto.randomUUID()'));
  assert.ok(retry.includes("setRecipientMode('selected')"));
  assert.ok(retry.includes('setCampaignRecipients(firstBatch)'));
  assert.ok(retry.includes('failedRecipients.slice(0,MAX_CAMPAIGN_RECIPIENTS)'));
  assert.ok(admin.includes('async function prepareNextCampaignRetryBatch()'));
  assert.ok(retry.includes("'/api/admin/email/campaign/preview'"));
  assert.ok(admin.includes('Prepare retry for {campaignResults.filter(result=>result.status===\'failed\').length} failed recipient(s)'));
  assert.ok(retry.includes('Previously successful recipients will not be included.'));
});
