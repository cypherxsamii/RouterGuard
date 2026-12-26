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
const { composeCampaign, composeCustomCampaign } = await import(moduleUrl);

test("campaign body and activation key are HTML-escaped", () => {
  const draft = composeCampaign('<img src=x onerror="alert(1)"> & welcome', undefined, '<script>alert(1)</script>');
  assert.ok(draft.html.includes("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;"));
  assert.ok(draft.html.includes("&amp; welcome"));
  assert.ok(draft.html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
  assert.ok(!draft.html.includes('<img src=x'));
  assert.ok(!draft.html.includes('<script>alert(1)</script>'));
});

test("only safe HTTP(S) links become buttons", () => {
  const draft = composeCampaign([
    "Official page: https://routerguard.example/security",
    "Unsafe scheme: javascript:alert(1)",
    "Credential URL: https://admin:secret@example.com/private",
  ].join("\n"));
  assert.ok(draft.html.includes('href="https://routerguard.example/security"'));
  assert.ok(draft.html.includes("javascript:alert(1)"));
  assert.ok(draft.html.includes("https://admin:secret@example.com/private"));
  assert.ok(!draft.html.includes('href="javascript:'));
  assert.ok(!draft.html.includes('href="https://admin:secret@example.com'));
});

test("campaign subject strips line breaks and is bounded", () => {
  const subject = "Release update\r\nBcc: attacker@example.com";
  const draft = composeCampaign("A product update.", subject);
  assert.equal(draft.subject, "Release update Bcc: attacker@example.com");
  assert.ok(!draft.subject.includes("\r"));
  assert.ok(!draft.subject.includes("\n"));
  assert.equal(composeCampaign("A message.", "S".repeat(180)).subject.length, 150);
});

test("coupon code and discount are rendered as a highlighted offer card", () => {
  const draft = composeCampaign("Save 25% off with coupon code SAFE25 before checkout.");
  assert.ok(draft.html.includes("SPECIAL OFFER"));
  assert.ok(draft.html.includes("25% off"));
  assert.ok(draft.html.includes("YOUR COUPON CODE"));
  assert.ok(draft.html.includes(">SAFE25</div>"));
});

test("Roman Urdu offer notes preserve the exact coupon code and keep the offer badge aligned", () => {
  const draft = composeCampaign("Coupon CODE ha Gaurd50 ismy 50% off ha new year k liye limited ha jo k 10 Jan tak valid rahy ga");
  assert.ok(draft.html.includes("SPECIAL OFFER"));
  assert.ok(draft.html.includes("50% off"));
  assert.ok(draft.html.includes(">Gaurd50</div>"));
  assert.ok(!draft.html.includes(">CODE</div>"));
  assert.ok(draft.html.includes("routerguard-special-offer-ribbon.png"));
  assert.ok(!draft.html.includes("transform:rotate(-45deg)"));
});

test("offer card follows the introduction and supports manual badge and artwork settings", () => {
  const draft = composeCampaign("Hello community.\n\nSave 25% off with coupon code TEST25.\n\nThank you for your support.", undefined, undefined, {
    badgeAngle: -45, badgeSize: 14, badgePosition: "right", badgeX: 88, badgeY: 50, imageUrl: "https://cdn.example.test/offer.png"
  });
  const intro = draft.html.indexOf("Hello community.");
  const card = draft.html.indexOf("SPECIAL OFFER");
  const later = draft.html.indexOf("Save 25% off with coupon code TEST25.");
  assert.ok(intro >= 0 && card > intro && later > card);
  assert.ok(draft.html.includes("routerguard-special-offer-ribbon.png"));
  assert.ok(draft.html.includes('width="112"'));
  assert.ok(draft.html.includes('valign="middle"'));
  assert.ok(draft.html.includes('src="https://cdn.example.test/offer.png"'));
});

test("custom campaign artwork is shown even when there is no coupon or activation key", () => {
  const draft = composeCampaign("A product announcement for our community.", undefined, undefined, { imageUrl: "https://cdn.example.test/announcement.png" });
  assert.ok(draft.html.includes('src="https://cdn.example.test/announcement.png"'));
  assert.ok(!draft.html.includes("SPECIAL OFFER"));
});

test("custom campaign artwork accepts only credential-free HTTPS URLs and escapes attributes", () => {
  const safe = composeCampaign("A product announcement.", undefined, undefined, {
    imageUrl: "https://cdn.example.test/offer.png?campaign=summer&source=admin"
  });
  assert.ok(safe.html.includes('src="https://cdn.example.test/offer.png?campaign=summer&amp;source=admin"'));

  for (const imageUrl of [
    "http://cdn.example.test/offer.png",
    "javascript:alert(1)",
    "https://user:secret@cdn.example.test/offer.png",
    "not-a-url"
  ]) {
    const draft = composeCampaign("A product announcement.", undefined, undefined, { imageUrl });
    assert.ok(!draft.html.includes("Campaign artwork"), "Unsafe artwork URL was rendered: " + imageUrl);
    assert.ok(!draft.html.includes('src="' + imageUrl + '"'), "Unsafe artwork URL was included: " + imageUrl);
  }
});

test("selected ribbon angle is preserved with an email-client-safe pre-rendered asset", () => {
  const positive = composeCampaign("Save 20% off with coupon code ANGLE20.", undefined, undefined, { badgeAngle: 30 });
  const negative = composeCampaign("Save 20% off with coupon code ANGLE20.", undefined, undefined, { badgeAngle: -90 });
  const rounded = composeCampaign("Save 20% off with coupon code ANGLE20.", undefined, undefined, { badgeAngle: 37 });
  assert.ok(positive.html.includes("routerguard-special-offer-ribbon-plus-30.png"));
  assert.ok(negative.html.includes("routerguard-special-offer-ribbon-minus-90.png"));
  assert.ok(rounded.html.includes("routerguard-special-offer-ribbon-plus-30.png"));
});

test("every supported ribbon angle resolves to an existing deployed PNG asset", () => {
  const angles = Array.from({ length: 13 }, (_, index) => -90 + index * 15);
  for (const angle of angles) {
    const asset = angle === -45
      ? "routerguard-special-offer-ribbon.png"
      : "routerguard-special-offer-ribbon-" + (angle < 0 ? "minus-" + Math.abs(angle) : "plus-" + angle) + ".png";
    const assetSource = readFileSync(new URL("../../../public/" + asset, import.meta.url));
    assert.equal(assetSource.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", "Missing or invalid PNG ribbon asset for " + angle + " degrees");
    assert.equal(assetSource.readUInt32BE(16), 128, "Unexpected ribbon width for " + angle + " degrees");
    assert.equal(assetSource.readUInt32BE(20), 128, "Unexpected ribbon height for " + angle + " degrees");
    const draft = composeCampaign("Save 20% off with coupon code ANGLE20.", undefined, undefined, { badgeAngle: angle });
    assert.ok(draft.html.includes("https://router-guard.pages.dev/" + asset), "Email does not reference the " + angle + " degree asset");
  }
});

test("all six snapped ribbon positions are represented in the email HTML", () => {
  const cases = [
    { name: "left-top", badgePosition: "left", badgeX: 12, badgeY: 12, valign: "top", order: "left" },
    { name: "left-middle", badgePosition: "left", badgeX: 12, badgeY: 50, valign: "middle", order: "left" },
    { name: "left-bottom", badgePosition: "left", badgeX: 12, badgeY: 88, valign: "bottom", order: "left" },
    { name: "right-top", badgePosition: "right", badgeX: 88, badgeY: 12, valign: "top", order: "right" },
    { name: "right-middle", badgePosition: "right", badgeX: 88, badgeY: 50, valign: "middle", order: "right" },
    { name: "right-bottom", badgePosition: "right", badgeX: 88, badgeY: 88, valign: "bottom", order: "right" },
  ];
  for (const position of cases) {
    const draft = composeCampaign("Save 20% off with coupon code POSITION20.", undefined, undefined, {
      badgeAngle: 45,
      badgePosition: position.badgePosition,
      badgeX: position.badgeX,
      badgeY: position.badgeY,
    });
    const ribbonIndex = draft.html.indexOf("SPECIAL OFFER");
    const cardIndex = draft.html.indexOf("YOUR COUPON CODE");
    const ribbonCell = draft.html.slice(ribbonIndex - 180, ribbonIndex + 180);
    assert.ok(ribbonCell.includes('valign="' + position.valign + '"'), position.name + " vertical alignment was not applied");
    assert.ok(draft.html.includes("routerguard-special-offer-ribbon-plus-45.png"), position.name + " angle was not preserved");
    assert.ok(position.order === "left" ? ribbonIndex < cardIndex : ribbonIndex > cardIndex, position.name + " horizontal side was not applied");
  }
});

test("campaign input limits reject empty, oversized messages and oversized keys", () => {
  assert.throws(() => composeCampaign("   "), /between 1 and 12,000 characters/);
  assert.throws(() => composeCampaign("x".repeat(12001)), /between 1 and 12,000 characters/);
  assert.throws(() => composeCampaign("Valid message", undefined, "K".repeat(181)), /Activation key is invalid/);
});

test("plain-text fallback preserves the authored message and activation key", () => {
  const draft = composeCampaign("Hello users.\n\nVisit https://routerguard.example", undefined, "RG-ABC123");
  assert.ok(draft.text.includes("Hello users."));
  assert.ok(draft.text.includes("https://routerguard.example"));
  assert.ok(draft.text.includes("RG-ABC123"));
});

test("every campaign carries the RouterGuard logo and permanent Gmail contact action", () => {
  const draft = composeCampaign("A short product announcement.");
  assert.ok(draft.html.includes('src="cid:routerguard-logo"'));
  assert.ok(draft.html.includes('mailto:routerguard.official@gmail.com'));
  assert.ok(draft.html.includes("Email RouterGuard"));
});

test("WhatsApp action appears only when an actual phone number is supplied", () => {
  const withPhone = composeCampaign("Contact our team at +923001234567 for details.");
  const withoutPhone = composeCampaign("A general RouterGuard announcement.");
  assert.ok(withPhone.html.includes("https://wa.me/923001234567"));
  assert.ok(!withoutPhone.html.includes("https://wa.me/"));
});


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
