import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const admin = await readFile(new URL('../src/AdminPanel.tsx', import.meta.url), 'utf8');
const ribbonFunction = admin.slice(
  admin.indexOf('function insertCampaignOfferRibbon()'),
  admin.indexOf('async function generateCampaign()', admin.indexOf('function insertCampaignOfferRibbon()'))
);

test('campaign ribbon insertion refuses to add a second RouterGuard diagonal ribbon', () => {
  const duplicateGuard = ribbonFunction.indexOf("campaignHtml.includes('RouterGuard diagonal offer ribbon: Outlook desktop uses VML; other clients use CSS.')");
  const insertMarkup = ribbonFunction.indexOf("const ribbon=");
  assert.ok(duplicateGuard >= 0, 'must detect the existing RouterGuard ribbon marker');
  assert.ok(insertMarkup > duplicateGuard, 'must reject duplicates before constructing or inserting markup');
  assert.ok(ribbonFunction.includes("setCampaignError('A diagonal offer ribbon is already in this email."));
  assert.ok(ribbonFunction.includes("return;}const label=campaignRibbonText.trim().slice(0,48)"));
});

test('campaign ribbon insertion still requires a complete HTML body and preserves the existing body content', () => {
  assert.ok(ribbonFunction.includes("if(!/<body\\b[^>]*>/i.test(campaignHtml))"));
  assert.ok(ribbonFunction.includes("campaignHtml.replace(/(<body\\b[^>]*>)/i,'$1'+ribbon)"));
  assert.ok(ribbonFunction.includes('<!--[if mso]>'));
  assert.ok(ribbonFunction.includes('<!--[if !mso]><!-->'));
});
