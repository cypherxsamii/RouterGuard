import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Buffer } from "node:buffer";
import ts from "typescript";

const source = readFileSync(new URL("./campaign.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ES2022,
  },
}).outputText;
const moduleUrl = "data:text/javascript;base64," + Buffer.from(compiled).toString("base64");
const { composeCustomCampaign } = await import(moduleUrl);

test("custom HTML composer preserves user-authored HTML and CSS without adding a template", () => {
  const source = '<!doctype html><html><head><style>body{color:#123456}</style></head><body><table><tr><td><img src="https://cdn.example.test/a.png"><a href="https://example.test">Visit</a></td></tr></table></body></html>';
  const draft = composeCustomCampaign(source, "My campaign");
  assert.equal(draft.subject, "My campaign");
  assert.equal(draft.html, source);
  assert.ok(draft.text.includes("Visit"));
  assert.ok(!draft.html.includes("SPECIAL OFFER"));
  assert.ok(!draft.html.includes("RouterGuard"));
});

test("custom HTML composer rejects scripts, handlers, unsafe URLs and oversized or incomplete documents", () => {
  const base = '<!doctype html><html><head></head><body>hello</body></html>';
  assert.throws(() => composeCustomCampaign(base.replace("hello", '<script>alert(1)</script>')), /unsafe HTML/);
  assert.throws(() => composeCustomCampaign(base.replace("hello", '<img src=x onerror="alert(1)">')), /unsafe HTML/);
  assert.throws(() => composeCustomCampaign(base.replace("hello", '<a href="javascript:alert(1)">x</a>')), /unsafe HTML/);
  assert.throws(() => composeCustomCampaign('<html><head></head><div>missing body</div></html>'), /complete HTML email document/);
  assert.throws(() => composeCustomCampaign("x".repeat(100001)), /between 1 and 100,000/);
});

test("custom HTML subject strips newlines and limits length", () => {
  const source = '<html><head></head><body>Hello</body></html>';
  const draft = composeCustomCampaign(source, "Release\r\nBcc:bad@example.test");
  assert.equal(draft.subject, "Release Bcc:bad@example.test");
  assert.equal(composeCustomCampaign(source, "S".repeat(180)).subject.length, 150);
});


test("custom HTML composer rejects entity-encoded and whitespace-obfuscated unsafe URL schemes", () => {
  const base = '<!doctype html><html><head></head><body>CONTENT</body></html>';
  const blocked = [
    '<a href="javascript&#58;alert(1)">x</a>',
    '<a href="javascript&colon;alert(1)">x</a>',
    '<a href="java&#x09;script:alert(1)">x</a>',
    '<a href="java&#10;script:alert(1)">x</a>',
    '<a href="java\tscript:alert(1)">x</a>',
    '<a href="java\nscript:alert(1)">x</a>',
    '<a href="vbscript&#58;msgbox(1)">x</a>',
  ];
  for (const markup of blocked) {
    assert.throws(
      () => composeCustomCampaign(base.replace("CONTENT", markup)),
      /unsafe HTML/,
      "unsafe obfuscated URL must be rejected: " + JSON.stringify(markup)
    );
  }
});

test("custom HTML composer rejects non-web URL schemes and legacy CSS execution", () => {
  const base = '<!doctype html><html><head></head><body>CONTENT</body></html>';
  const blocked = [
    '<a href="data:text/html;base64,PHNjcmlwdD4=">x</a>',
    '<img src="data:image/svg+xml;base64,PHN2Zz4=">',
    '<a href="file:///etc/passwd">x</a>',
    '<a href="blob:https://example.test/id">x</a>',
    '<div style="width:expression(alert(1))">x</div>',
    '<style>.x{background:url(data:text/html,hello)}</style>',
  ];
  for (const markup of blocked) {
    assert.throws(
      () => composeCustomCampaign(base.replace("CONTENT", markup)),
      /unsafe HTML/,
      "unsafe URL or CSS must be rejected: " + JSON.stringify(markup)
    );
  }
});

test("custom HTML composer rejects CSS-escaped unsafe URL schemes", () => {
  const base = '<html><head></head><body>CONTENT</body></html>';
  const blocked = [
    '<style>.x{background:url(j\\61vascript:alert(1))}</style>',
    '<div style="background-image:url(vb\\73 cript:msgbox(1))">x</div>',
    '<style>.x{background:url(\\64 ata:text/html,hello)}</style>',
  ];
  for (const markup of blocked) {
    assert.throws(() => composeCustomCampaign(base.replace("CONTENT", markup)), /unsafe HTML/);
  }
});

test("custom HTML composer preserves email-client-friendly table layout and inline styles verbatim", () => {
  const html = '<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>@media only screen and (max-width:600px){.container{width:100%!important}}</style></head><body><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;border-collapse:collapse"><tr><td style="padding:24px;font-family:Arial,sans-serif;color:#182230"><h1 style="margin:0;font-size:24px;line-height:1.3">Release update</h1><p style="margin:16px 0 0">Details inside.</p></td></tr></table></body></html>';
  const draft = composeCustomCampaign(html, "Release update");
  assert.equal(draft.html, html);
  assert.ok(draft.html.includes('role="presentation"'));
  assert.ok(draft.html.includes('cellpadding="0" cellspacing="0"'));
  assert.ok(draft.html.includes('style="padding:24px;font-family:Arial,sans-serif;color:#182230"'));
  assert.ok(draft.html.includes("@media only screen and (max-width:600px)"));
});

test("custom HTML composer preserves responsive image and absolute web-link markup", () => {
  const html = '<html><head></head><body><a href="https://routerguard.example.test/releases" target="_blank"><img src="https://cdn.example.test/release.png" width="560" alt="Read release notes" style="display:block;width:100%;max-width:560px;height:auto;border:0"></a></body></html>';
  const draft = composeCustomCampaign(html);
  assert.equal(draft.html, html);
  assert.ok(draft.html.includes('href="https://routerguard.example.test/releases"'));
  assert.ok(draft.html.includes('alt="Read release notes"'));
  assert.ok(draft.html.includes("max-width:560px;height:auto"));
});

test("custom HTML plain-text alternative contains readable content but not embedded CSS", () => {
  const html = '<html><head><style>.hidden{display:none}</style></head><body><table><tr><td><h1>RouterGuard release</h1><p>New security updates are available.</p><a href="https://routerguard.example.test/releases">Read release notes</a></td></tr></table></body></html>';
  const draft = composeCustomCampaign(html);
  assert.match(draft.text, /RouterGuard release/);
  assert.match(draft.text, /New security updates are available\./);
  assert.match(draft.text, /Read release notes/);
  assert.doesNotMatch(draft.text, /\.hidden\s*\{/);
});


test("custom HTML plain-text alternative includes image alt text and destinations for useful links", () => {
  const html = '<html><head></head><body><h1>Release</h1><a href="https://routerguard.example.test/releases"><img src="https://cdn.example.test/banner.png" alt="View release notes"></a><p><a href="https://routerguard.example.test/pricing">Compare plans</a></p><a href="#details">Jump to details</a><a href="mailto:support@routerguard.example.test">Email support</a></body></html>';
  const draft = composeCustomCampaign(html);
  assert.match(draft.text, /View release notes/);
  assert.match(draft.text, /https:\/\/routerguard\.example\.test\/releases/);
  assert.match(draft.text, /Compare plans \(https:\/\/routerguard\.example\.test\/pricing\)/);
  assert.match(draft.text, /Jump to details/);
  assert.doesNotMatch(draft.text, /\(#details\)/);
  assert.match(draft.text, /Email support/);
  assert.doesNotMatch(draft.text, /mailto:/);
});
