import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const admin = await readFile(new URL('../src/AdminPanel.tsx', import.meta.url), 'utf8');

test('visual editor marks the CSS offer ribbon label as the editable VML counterpart', () => {
  assert.ok(admin.includes('class="rg-campaign-offer-ribbon-label"'));
});

test('visual editor exports selected offer ribbon X/Y and angle into Outlook VML', () => {
  const editor = admin.slice(admin.indexOf('function buildCampaignEditorDocument'), admin.indexOf('export default function AdminPanel'));
  assert.ok(editor.includes("selected?.classList.contains('rg-campaign-offer-ribbon-label')"));
  assert.ok(editor.includes("Number(selected.dataset.rgX||0)"));
  assert.ok(editor.includes("Number(selected.dataset.rgY||0)"));
  assert.ok(editor.includes("Number(selected.dataset.rgAngle||0)"));
  assert.ok(editor.includes('(<v:rect\\b[^>]*\\bstyle=")'));
  assert.ok(editor.includes("';left:'+vmlRibbon.x+'px;top:'+vmlRibbon.y+'px;rotation:'+vmlRibbon.angle+';'"));
  assert.ok(editor.includes("return '<!doctype html>'+output"));
});

test('non-ribbon selections do not rewrite Outlook VML positioning', () => {
  const editor = admin.slice(admin.indexOf('function buildCampaignEditorDocument'), admin.indexOf('export default function AdminPanel'));
  assert.ok(editor.includes("const vmlRibbon=selected?.classList.contains('rg-campaign-offer-ribbon-label')?"));
  assert.ok(editor.includes('if(vmlRibbon){output='));
});
