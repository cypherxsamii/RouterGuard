import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const admin = await readFile(new URL('../src/AdminPanel.tsx', import.meta.url), 'utf8');

test('visual editor marks the CSS offer ribbon label as the editable VML counterpart', () => {
  assert.ok(admin.includes('class="rg-campaign-offer-ribbon-label"'));
});

test('visual editor exports selected offer ribbon X/Y and angle into Outlook VML', () => {
  const editor = admin.slice(admin.indexOf('function buildCampaignEditorDocument'), admin.indexOf('export default function AdminPanel'));
  assert.ok(editor.includes("document.querySelector('.rg-campaign-offer-ribbon-label')"));
  assert.ok(editor.includes("Number(ribbonElement.dataset.rgX||0)"));
  assert.ok(editor.includes("Number(ribbonElement.dataset.rgY||0)"));
  assert.ok(editor.includes("Number(ribbonElement.dataset.rgAngle||0)"));
  assert.ok(editor.includes('(<v:rect\\b[^>]*\\bstyle=")'));
  assert.ok(editor.includes("vmlRibbon.x+'px;top:'+vmlRibbon.y+'px;rotation:'+vmlRibbon.angle"));
  assert.ok(editor.includes("return '<!doctype html>'+output"));
});

test('non-ribbon selections do not rewrite Outlook VML positioning', () => {
  const editor = admin.slice(admin.indexOf('function buildCampaignEditorDocument'), admin.indexOf('export default function AdminPanel'));
  assert.ok(editor.includes("const ribbonElement=document.querySelector('.rg-campaign-offer-ribbon-label')"));
  assert.ok(editor.includes('if(vmlRibbon){output='));
});


test('Outlook VML ribbon offsets remain synchronized after another element is selected', () => {
  const editor = admin.slice(admin.indexOf('function buildCampaignEditorDocument'), admin.indexOf('export default function AdminPanel'));
  const ribbonLookup = editor.indexOf("const ribbonElement=document.querySelector('.rg-campaign-offer-ribbon-label')");
  const cleanup = editor.indexOf("copy.querySelectorAll('[data-rg-x],[data-rg-y],[data-rg-angle],[data-rg-base-transform]')");
  assert.ok(ribbonLookup >= 0 && cleanup > ribbonLookup, 'read ribbon state before editor metadata is stripped');
  assert.ok(editor.includes("const vmlRibbon=ribbonElement?{x:Number(ribbonElement.dataset.rgX||0),y:Number(ribbonElement.dataset.rgY||0),angle:Number(ribbonElement.dataset.rgAngle||0)}:null"));
});
