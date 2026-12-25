import test from "node:test";
import assert from "node:assert/strict";
import { normalizeCampaignAiDraft } from "./campaign-copy.mjs";

test("accepts a valid JSON campaign draft", () => {
  assert.deepEqual(normalizeCampaignAiDraft('{"subject":"Release update","message":"The release is ready."}', "Facts"), {
    subject: "Release update", message: "The release is ready.", fallback: false
  });
});

test("extracts JSON wrapped in markdown and surrounding model text", () => {
  const result = normalizeCampaignAiDraft('Here is the draft:\n```json\n{"subject":"Launch","message":"New release details."}\n```', "Facts");
  assert.equal(result.subject, "Launch");
  assert.equal(result.message, "New release details.");
  assert.equal(result.fallback, false);
});

test("falls back to the exact admin concept when model output is malformed", () => {
  const concept = "Release notice\nNew dashboard features are available.";
  const result = normalizeCampaignAiDraft("not valid JSON", concept);
  assert.equal(result.subject, "Release notice");
  assert.equal(result.message, concept);
  assert.equal(result.fallback, true);
});

test("falls back when the model returns incomplete or oversized fields", () => {
  const concept = "Coupon details supplied by the admin.";
  assert.equal(normalizeCampaignAiDraft('{"subject":"Only a subject"}', concept).message, concept);
  assert.equal(normalizeCampaignAiDraft(JSON.stringify({subject:"Too long",message:"x".repeat(12001)}), concept).fallback, true);
});

test("never invents campaign facts in fallback", () => {
  const concept = "RouterGuard maintenance notice.";
  const result = normalizeCampaignAiDraft("", concept);
  assert.equal(result.message, concept);
  assert.equal(result.subject, "RouterGuard maintenance notice");
});
