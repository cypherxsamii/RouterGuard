import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const admin = await readFile(new URL('../src/AdminPanel.tsx', import.meta.url), 'utf8');
const worker = await readFile(new URL('../worker/src/index.ts', import.meta.url), 'utf8');

const campaignRoute = worker.split('if (adminCampaignRoute && request.method === "POST")')[1]?.split('if (adminCampaignRoute)')[0] ?? '';
const adminGate = worker.slice(worker.indexOf('const adminCampaignRoute'), worker.indexOf('const userKeyRoute'));

test('campaign generate, preview and send endpoints require a verified admin with authenticator MFA', () => {
  assert.ok(adminGate.includes('url.pathname === "/api/admin/email/campaign/generate"'));
  assert.ok(adminGate.includes('url.pathname === "/api/admin/email/campaign/preview"'));
  assert.ok(adminGate.includes('url.pathname === "/api/admin/email/campaign/send"'));
  assert.ok(worker.includes('(adminKeyRoute || adminAccountRoute || adminEmailTestRoute || adminCampaignRoute || adminAuditRoute) && (!account.emailVerified || account.role !== "admin" || !account.twoFactorEnabled)'));
});

test('campaign preview is composed server-side and returns rendered HTML without sending mail', () => {
  const preview = campaignRoute.indexOf('if (url.pathname.endsWith("/preview"))');
  const send = campaignRoute.indexOf('if (typeof body.requestId !== "string"', preview);
  assert.ok(campaignRoute.includes('draft = composeCustomCampaign('));
  assert.ok(preview >= 0 && send > preview);
  assert.ok(campaignRoute.includes('return json({ subject: draft.subject, html: draft.html, text: draft.text }, 200'));
  assert.ok(!campaignRoute.slice(0, send).includes('sendCampaignGmail'));
});

test('campaign sends require a unique request ID and reject replay before recipient lookup or delivery', () => {
  const validateId = campaignRoute.indexOf('if (typeof body.requestId !== "string"');
  const claim = campaignRoute.indexOf('INSERT OR IGNORE INTO campaign_sends');
  const replay = campaignRoute.indexOf('if (!campaignClaim.meta.changes)');
  const lookup = campaignRoute.indexOf('if (sendAll)');
  const delivery = campaignRoute.indexOf('sendCampaignGmail(env, to, draft)');
  assert.ok(validateId >= 0);
  assert.ok(claim > validateId);
  assert.ok(replay > claim);
  assert.ok(lookup > replay);
  assert.ok(delivery > lookup);
  assert.ok(campaignRoute.includes('This campaign request was already processed.'));
});

test('all-recipient and selected-recipient sends recheck verified, non-admin, enabled accounts on the server', () => {
  const eligible = "u.emailVerified=1 AND COALESCE(u.role,'user') <> 'admin' AND COALESCE(c.status,'active') <> 'disabled'";
  assert.ok(campaignRoute.includes('if (sendAll)'));
  assert.ok(campaignRoute.includes(eligible));
  assert.ok(campaignRoute.includes('lower(u.email) IN ('));
  assert.ok(campaignRoute.includes('const allowed = new Set((rows.results ?? []).map((row) => row.email))'));
  assert.ok(campaignRoute.includes('if (allowed.size !== recipients.length)'));
  assert.ok(admin.includes("users.filter(user=>user.emailVerified&&user.status!=='disabled')"));
});

test('campaign delivery returns per-recipient outcomes and records aggregate admin audit data', () => {
  assert.ok(campaignRoute.includes('for (let offset = 0; offset < recipients.length; offset += 3)'));
  assert.ok(campaignRoute.includes('Promise.allSettled(batchEmails.map'));
  assert.ok(campaignRoute.includes('result.status === "fulfilled" ? { email, status: "sent" as const }'));
  assert.ok(campaignRoute.includes('status: "failed" as const, error: result.reason'));
  assert.ok(campaignRoute.includes('sent, failed, unknown, recipientCount: results.length, deliveryStatus: unknown ? "outcome_unknown" : failed ? "partial" : "accepted"'));
  assert.ok(campaignRoute.includes('result.reason instanceof SmtpDeliveryOutcomeUnknownError'));
  assert.ok(campaignRoute.includes('status: "unknown" as const'));
  assert.ok(campaignRoute.includes('if (outcome.status !== "unknown")'));
  assert.ok(campaignRoute.includes('return json({ status: unknown ? "unknown" : failed ? "partial" : "accepted", sent, failed, unknown, results }'));
});


test('failed campaign recipients above the 100-address limit are retried in reviewable batches', () => {
  assert.ok(admin.includes('const firstBatch=failedRecipients.slice(0,MAX_CAMPAIGN_RECIPIENTS)'));
  assert.ok(admin.includes('setCampaignRetryRemaining(failedRecipients.slice(MAX_CAMPAIGN_RECIPIENTS))'));
  assert.ok(admin.includes('async function prepareNextCampaignRetryBatch()'));
  assert.ok(admin.includes('campaignRetryRemaining.slice(0,MAX_CAMPAIGN_RECIPIENTS)'));
  assert.ok(admin.includes('setCampaignRetryRemaining(campaignRetryRemaining.slice(MAX_CAMPAIGN_RECIPIENTS))'));
  assert.ok(admin.includes('Prepare next retry batch'));
  assert.ok(admin.includes('Review the preview, then confirm Send campaign.'));
  assert.ok(admin.includes('setCampaignRetryRemaining(old=>[...firstBatch,...old])'));
});

test('retry batch outcomes update the existing per-recipient report without losing earlier results', () => {
  assert.ok(admin.includes('const merged=new Map(old.map(result=>[result.email.toLowerCase(),result]))'));
  assert.ok(admin.includes('delivered.forEach(result=>merged.set(result.email.toLowerCase(),result))'));
});

test('failed-recipient retry creates a fresh preview and includes only failed addresses', () => {
  const retry = admin.slice(admin.indexOf('async function retryFailedCampaign()'), admin.indexOf('async function create()'));
  assert.ok(retry.includes("getRetryableCampaignRecipients(campaignResults)"));
  assert.ok(retry.includes('setCampaignRequestId(crypto.randomUUID())'));
  assert.ok(retry.includes('setRecipientMode(\'selected\')'));
  assert.ok(retry.includes('setCampaignRecipients(firstBatch)'));
  assert.ok(retry.includes('failedRecipients.slice(0,MAX_CAMPAIGN_RECIPIENTS)'));
  assert.ok(admin.includes('async function prepareNextCampaignRetryBatch()'));
  assert.ok(retry.includes("'/api/admin/email/campaign/preview'"));
  assert.ok(retry.includes('Previously successful recipients will not be included.'));
});


test('campaign delivery persists each recipient state before SMTP and records final outcomes', () => {
  const initialize = campaignRoute.indexOf('INSERT INTO campaign_send_recipients (request_id,email,status,updated_at)');
  const sending = campaignRoute.indexOf("SET status='sending'");
  const smtp = campaignRoute.indexOf('sendCampaignGmail(env, to, draft)');
  const persistFinal = campaignRoute.indexOf('SET status=?,error=?,updated_at=? WHERE request_id=? AND email=?');
  assert.ok(initialize > campaignRoute.indexOf('if (sendAll)'));
  assert.ok(sending > initialize);
  assert.ok(smtp > sending);
  assert.ok(persistFinal > smtp);
  assert.ok(campaignRoute.includes('No email was sent.'));
});

test('campaign status endpoint is admin-owned and reports stale SMTP attempts as unknown, not failed', () => {
  assert.ok(worker.includes('url.pathname === "/api/admin/email/campaign/status"'));
  assert.ok(campaignRoute.includes('campaign_sends WHERE id=? AND admin_account_id=?'));
  assert.ok(campaignRoute.includes('FROM campaign_send_recipients WHERE request_id=?'));
  assert.ok(campaignRoute.includes('const updatedAtMs = Date.parse(row.updatedAt)'));
  assert.ok(campaignRoute.includes('!Number.isFinite(updatedAtMs) || updatedAtMs > nowMs || nowMs - updatedAtMs > 120000'));
  assert.ok(campaignRoute.includes('staleSending ? "unknown" : row.status'));
  assert.ok(campaignRoute.includes('unknown:results.filter(row=>row.status==="unknown").length'));
});

test('admin panel checks campaign status after interrupted sends and warns against retrying unknown SMTP outcomes', () => {
  assert.ok(admin.includes("request('/api/admin/email/campaign/status',{requestId})"));
  assert.ok(admin.includes('Do not retry these automatically'));
  assert.ok(admin.includes('Do not resend until the campaign status is checked.'));
  assert.ok(admin.includes('Check campaign status'));
});


test('campaign history is restricted to the signed-in MFA admin and returns only their latest twenty campaigns', () => {
  const historyRoute = worker.split('if (adminCampaignRoute && request.method === "GET" && url.pathname.endsWith("/history"))')[1]?.split('if (adminCampaignRoute && request.method === "POST")')[0] ?? '';
  assert.ok(adminGate.includes('url.pathname === "/api/admin/email/campaign/history"'));
  assert.ok(historyRoute.includes('WHERE c.admin_account_id=?'));
  assert.ok(historyRoute.includes('ORDER BY c.created_at DESC LIMIT 20'));
  assert.ok(historyRoute.includes("r.status='sent'"));
  assert.ok(historyRoute.includes("r.status='failed'"));
  assert.ok(historyRoute.includes("julianday(r.updated_at) IS NULL OR julianday(r.updated_at)>julianday('now') OR julianday(r.updated_at)<=julianday('now','-2 minutes')"));
  assert.ok(historyRoute.includes("julianday(r.updated_at)>julianday('now','-2 minutes')"));
  assert.ok(historyRoute.includes('return json({ campaigns: rows.results ?? [] }'));
});

test('admin panel restores campaign history and loads an individual saved delivery report', () => {
  assert.ok(admin.includes("request('/api/admin/email/campaign/history')"));
  assert.ok(admin.includes("request('/api/admin/email/campaign/status',{requestId})"));
  assert.ok(admin.includes('Recent campaign history'));
  assert.ok(admin.includes('Load report'));
  assert.ok(admin.includes('loadCampaignHistory();'));
});

 
test("malformed or future SMTP timestamps fail closed as unknown in both status and history", () => {
  const statusBlock = campaignRoute.slice(campaignRoute.indexOf('if (url.pathname.endsWith("/status"))'), campaignRoute.indexOf('if (url.pathname.endsWith("/generate"))'));
  assert.ok(statusBlock.includes("!Number.isFinite(updatedAtMs)"));
  assert.ok(statusBlock.includes("updatedAtMs > nowMs"));
  const historyRoute = worker.split('if (adminCampaignRoute && request.method === "GET" && url.pathname.endsWith("/history"))')[1]?.split('if (adminCampaignRoute && request.method === "POST")')[0] ?? "";
  assert.ok(historyRoute.includes("julianday(r.updated_at) IS NULL"));
  assert.ok(historyRoute.includes("julianday(r.updated_at)>julianday('now')"));
});


test('campaign setup failures release the idempotency claim and any partially inserted recipients before SMTP', () => {
  const release = campaignRoute.indexOf('const releaseCampaignClaim = async () =>');
  const setupTry = campaignRoute.indexOf('try {', release);
  const recipientLookup = campaignRoute.indexOf('SELECT lower(u.email) AS email', setupTry);
  const recipientInsert = campaignRoute.indexOf('INSERT INTO campaign_send_recipients', recipientLookup);
  const setupCatch = campaignRoute.indexOf('catch (error)', recipientInsert);
  const smtp = campaignRoute.indexOf('sendCampaignGmail(env, to, draft)');
  assert.ok(release > 0 && setupTry > release);
  assert.ok(recipientLookup > setupTry && recipientInsert > recipientLookup);
  assert.ok(setupCatch > recipientInsert && smtp > setupCatch);
  assert.ok(campaignRoute.includes('DELETE FROM campaign_send_recipients WHERE request_id=?'));
  assert.ok(campaignRoute.includes('DELETE FROM campaign_sends WHERE id=? AND admin_account_id=?'));
  assert.ok(campaignRoute.includes('Campaign delivery could not be initialized. No email was sent.'));
});


test('send-to-all campaigns enforce the same 100-recipient cap as selected and retry batches', () => {
  assert.ok(campaignRoute.includes("ORDER BY u.createdAt LIMIT 101"));
  assert.ok(campaignRoute.includes("if (recipients.length > 100)"));
  assert.ok(campaignRoute.includes("This campaign exceeds the 100-recipient safety limit."));
  assert.ok(admin.includes("const MAX_CAMPAIGN_RECIPIENTS=100"));
  assert.ok(admin.includes("Select up to '+MAX_CAMPAIGN_RECIPIENTS+' recipients per campaign."));
});


test('campaign delivery prunes completed history beyond 100 per admin but preserves in-flight SMTP attempts', () => {
  const sendRoute = worker.slice(worker.indexOf('const campaignClaim ='), worker.indexOf('if (userKeyRoute)'));
  assert.ok(sendRoute.includes('DELETE FROM campaign_sends WHERE admin_account_id=? AND id IN ('));
  assert.ok(sendRoute.includes('ORDER BY c.created_at DESC,c.id DESC LIMIT -1 OFFSET 100'));
  assert.ok(sendRoute.includes("r.status IN ('pending','sending')"));
  assert.ok(sendRoute.includes('Campaign history retention cleanup failed.'));
  const retentionDelete = sendRoute.indexOf('DELETE FROM campaign_sends WHERE admin_account_id=?');
  assert.ok(retentionDelete > sendRoute.indexOf('await recordAdminAudit(env, session.user.id, "campaign_delivery_attempted"'));
  assert.ok(retentionDelete < sendRoute.indexOf('return json({ status: failed ? "partial" : "accepted"'));
});

test('campaign history refreshes after delivery and status recovery without requiring a manual page refresh', () => {
  const send = admin.slice(admin.indexOf('async function sendCampaign()'), admin.indexOf('async function checkCampaignStatus()'));
  const status = admin.slice(admin.indexOf('async function checkCampaignStatus()'), admin.indexOf('function updateCampaignRecipient'));
  assert.ok(send.includes('await Promise.all([loadAudit(),loadCampaignHistory()])'));
  assert.ok(send.includes('await loadCampaignHistory()'));
  assert.ok(status.includes('await loadCampaignHistory()'));
});


test('loading a saved campaign report refreshes recent campaign history after status recovery', () => {
  const report = admin.slice(admin.indexOf('async function loadCampaignReport('), admin.indexOf('async function testEmail('));
  assert.ok(report.includes("request('/api/admin/email/campaign/status',{requestId})"));
  assert.ok(report.includes('await loadCampaignHistory()'));
});


test('historical campaign reports cannot retry failed recipients using the current editor draft', () => {
  assert.ok(admin.includes('const [campaignReportReadOnly,setCampaignReportReadOnly]=useState(false)'));
  const report = admin.slice(admin.indexOf('async function loadCampaignReport('), admin.indexOf('async function testEmail('));
  assert.ok(report.includes('setCampaignReportReadOnly(true)'));
  const retry = admin.slice(admin.indexOf('async function retryFailedCampaign()'), admin.indexOf('async function prepareNextCampaignRetryBatch()'));
  assert.ok(retry.includes('if(campaignReportReadOnly)'));
  assert.ok(retry.includes('original email content is not stored'));
  assert.ok(admin.includes('campaignResults.some(result=>result.status===\'failed\')&&!campaignReportReadOnly'));
  assert.ok(admin.includes('setCampaignReportReadOnly(false)'));
});


test('campaign previews and AI drafts are discarded when the editor changes during an in-flight request', () => {
  assert.ok(admin.includes("import {useEffect,useRef,useState} from 'react'"));
  assert.ok(admin.includes('const campaignDraftRevision=useRef(0)'));
  assert.ok(admin.includes('function invalidateCampaignPreview(){campaignDraftRevision.current+=1;setCampaignPreview(null);}'));
  assert.ok(admin.includes('if(campaignDraftRevision.current===draftRevision)setCampaignPreview(data)'));
  assert.ok(admin.includes('The draft changed while preview was generating. The stale preview was discarded'));
  assert.ok(admin.includes('if(campaignDraftRevision.current!==draftRevision)'));
  assert.ok(admin.includes('Your draft changed while AI was working. Your edits were kept'));
  assert.ok(admin.includes('The draft changed while the retry preview was generating. The stale preview was discarded'));
});


test('editing the campaign concept invalidates an in-flight AI-generated draft', () => {
  assert.ok(admin.includes('value={campaignConcept} onChange={e=>{setCampaignConcept(e.target.value);invalidateCampaignPreview();}}'));
  assert.ok(admin.includes('const draftRevision=++campaignDraftRevision.current'));
  assert.ok(admin.includes('if(campaignDraftRevision.current!==draftRevision)'));
  assert.ok(admin.includes('Your draft changed while AI was working. Your edits were kept'));
});

test('campaign preview can switch between desktop and mobile widths without changing the email source', () => {
  assert.ok(admin.includes("const [campaignPreviewViewport,setCampaignPreviewViewport]=useState<'desktop'|'mobile'>('desktop')"));
  assert.ok(admin.includes('aria-label="Preview screen size"'));
  assert.ok(admin.includes("setCampaignPreviewViewport('desktop')"));
  assert.ok(admin.includes("setCampaignPreviewViewport('mobile')"));
  assert.ok(admin.includes('srcDoc={campaignEditorEnabled?buildCampaignEditorDocument(campaignPreview.html):campaignPreview.html}'));
  assert.ok(admin.includes('data-viewport={campaignPreviewViewport}'));
});


test('visual campaign rotation exports vendor-prefixed transforms and warns about email-client limitations',()=>{
  assert.ok(admin.includes("selected.style.setProperty('transform',transform)"));
  assert.ok(admin.includes("selected.style.setProperty('-webkit-transform',transform)"));
  assert.ok(admin.includes("selected.style.setProperty('-ms-transform',transform)"));
  assert.ok(admin.includes("selected.style.setProperty('transform-origin','center center')"));
  assert.ok(admin.includes('campaign-compat-note'));
  assert.ok(admin.includes('Outlook desktop and some email clients may ignore rotation'));
});


test('visual campaign editor exposes exact bounded X/Y positioning controls and persists position changes into the HTML draft',()=>{
  assert.ok(admin.includes("type:'rg-campaign-editor-set-position'"));
  assert.ok(admin.includes('Selected element horizontal offset'));
  assert.ok(admin.includes('Selected element vertical offset'));
  assert.ok(admin.includes('Reset position'));
  assert.ok(admin.includes('Math.max(-2000,Math.min(2000,Number(event.data.x)||0))'));
  assert.ok(admin.includes('Math.max(-2000,Math.min(2000,Number(event.data.y)||0))'));
  assert.ok(admin.includes("x:selected?Number(selected.dataset.rgX||0):0"));
  assert.ok(admin.includes("y:selected?Number(selected.dataset.rgY||0):0"));
  assert.ok(admin.includes('setCampaignSelectedX(Number(data.x)||0)'));
  assert.ok(admin.includes('setCampaignSelectedY(Number(data.y)||0)'));
});

test('pointer selection publishes the selected element current X/Y offsets to keep controls synchronized', () => {
  const pointerSelection = admin.match(/send\('select',\{angle:Number\(selected\.dataset\.rgAngle\),x:Number\(selected\.dataset\.rgX\|\|0\),y:Number\(selected\.dataset\.rgY\|\|0\),label:/);
  assert.ok(pointerSelection, 'pointerdown selection must publish both current offsets');
  assert.ok(admin.includes("setCampaignSelectedX(Number(data.x)||0);setCampaignSelectedY(Number(data.y)||0);"));
});

test('campaign builder inserts a 45-degree offer ribbon with Outlook VML and CSS fallback', () => {
  assert.ok(admin.includes('Insert 45° offer ribbon'));
  assert.ok(admin.includes('aria-label="Diagonal offer ribbon text"'));
  assert.ok(admin.includes('xmlns:v="urn:schemas-microsoft-com:vml"'));
  assert.ok(admin.includes('rotation:45;v-text-anchor:middle;'));
  assert.ok(admin.includes('<!--[if mso]>'));
  assert.ok(admin.includes('<!--[if !mso]><!-->'));
  assert.ok(admin.includes('transform:rotate(45deg)'));
  assert.ok(admin.includes("campaignHtml.replace(/(<body\\\\b[^>]*>)/i,'$1'+ribbon)"));
  assert.ok(admin.includes("const safeLabel=escapeHtml(label)"));
  assert.ok(admin.includes("slice(0,48)"));
  assert.ok(admin.includes('Outlook desktop uses a VML-specific version'));
});
