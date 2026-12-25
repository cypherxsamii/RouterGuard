import test from "node:test";
import assert from "node:assert/strict";
import { normalizeCampaignAiDraft } from "./campaign-copy.mjs";

test("accepts a valid rewritten JSON campaign draft", () => {
  assert.deepEqual(normalizeCampaignAiDraft('{"subject":"Release update","message":"The release is ready for customers."}', "Facts"), { subject:"Release update", message:"The release is ready for customers.", fallback:false });
});
test("malformed output produces professional copy, not copied notes", () => {
  const concept = "Release notice\nNew dashboard features are available.";
  const result = normalizeCampaignAiDraft("not valid JSON", concept);
  assert.equal(result.subject, "Discover the latest RouterGuard update");
  assert.match(result.message, /Hello RouterGuard community/);
  assert.match(result.message, /New dashboard features are available/);
  assert.notEqual(result.message, concept);
  assert.equal(result.fallback, true);
});
test("model echo is rejected", () => {
  const concept = "Please tell users our new dashboard update is ready.";
  const result = normalizeCampaignAiDraft(JSON.stringify({subject:concept,message:concept}), concept);
  assert.equal(result.fallback, true);
  assert.notEqual(result.message, concept);
});
test("fallback adapts subject to offer and security notes", () => {
  assert.equal(normalizeCampaignAiDraft("", "Coupon SAFE25 gives 25% off the Advanced plan.").subject, "A special RouterGuard offer for you");
  assert.equal(normalizeCampaignAiDraft("", "Security maintenance notice.").subject, "Important security update from RouterGuard");
});
test("incomplete or oversized model fields use professional fallback", () => {
  const concept = "Coupon details supplied by the admin.";
  assert.notEqual(normalizeCampaignAiDraft('{"subject":"Only a subject"}', concept).message, concept);
  assert.equal(normalizeCampaignAiDraft(JSON.stringify({subject:"Too long",message:"x".repeat(12001)}), concept).fallback, true);
});
