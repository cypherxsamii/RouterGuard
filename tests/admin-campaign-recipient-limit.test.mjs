import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const admin = await readFile(new URL('../src/AdminPanel.tsx', import.meta.url), 'utf8');
const worker = await readFile(new URL('../worker/src/index.ts', import.meta.url), 'utf8');

test('selected campaign recipient UI enforces the server 100-address limit before send', () => {
  assert.ok(admin.includes('const MAX_CAMPAIGN_RECIPIENTS=100'));
  assert.ok(admin.includes('campaignRecipients.length>=MAX_CAMPAIGN_RECIPIENTS'));
  assert.ok(admin.includes('up to \'+MAX_CAMPAIGN_RECIPIENTS+\' recipients per campaign.'));
  assert.ok(admin.includes("disabled={recipientMode==='all'||(campaignRecipients.length>=MAX_CAMPAIGN_RECIPIENTS&&!campaignRecipients.includes(user.email))}"));
  assert.ok(admin.includes('Selected: {campaignRecipients.length}/{MAX_CAMPAIGN_RECIPIENTS}'));
  assert.ok(admin.includes('campaignRecipients.length>MAX_CAMPAIGN_RECIPIENTS'));
});

test('Worker independently rejects selected campaigns above 100 recipients', () => {
  assert.ok(worker.includes('body.recipients.length > 100'));
});
