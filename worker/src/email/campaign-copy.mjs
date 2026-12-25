function professionalFallback(concept) {
  const notes = concept.trim().replace(/\s+/g, " ");
  const lower = notes.toLowerCase();
  let subject = "A new update from RouterGuard";
  if (/\b(security|suspicious|protect|privacy|incident|maintenance)\b/.test(lower)) subject = "Important security update from RouterGuard";
  else if (/\b(release|launch|new feature|update|dashboard)\b/.test(lower)) subject = "Discover the latest RouterGuard update";
  else if (/\b(coupon|promo|discount|offer|save|% off)\b/.test(lower)) subject = "A special RouterGuard offer for you";
  else if (/\b(activation key|activation|license|plan)\b/.test(lower)) subject = "Your RouterGuard plan update";
  const message = ["Hello RouterGuard community,", "", "We’re getting in touch to share an update from RouterGuard. Please review the information below:", "", notes, "", "We appreciate your continued trust in RouterGuard. Please use the details and any official links included above if you would like to take the next step.", "", "Best regards,", "The RouterGuard Team"].join("\n");
  return { subject, message: message.slice(0, 12000), fallback: true };
}

function isUnrewrittenDraft(subject, message, concept) {
  const normalize = (value) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const source = normalize(concept);
  return normalize(message) === source || normalize(subject) === source || (source.length > 35 && normalize(message).includes(source));
}

export function normalizeCampaignAiDraft(raw, concept) {
  if (typeof raw !== "string" || !raw.trim()) return professionalFallback(concept);
  const cleaned = raw.trim().replace(/^\x60\x60\x60(?:json)?\s*/i, "").replace(/\s*\x60\x60\x60$/, "");
  const candidates = [cleaned];
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) candidates.push(cleaned.slice(firstBrace, lastBrace + 1));
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      const subject = typeof parsed?.subject === "string" ? parsed.subject.trim().replace(/[\r\n]/g, " ").slice(0, 150) : "";
      const message = typeof parsed?.message === "string" ? parsed.message.trim() : "";
      if (subject && message && message.length <= 12000 && !isUnrewrittenDraft(subject, message, concept)) return { subject, message, fallback: false };
    } catch { /* Try an extracted JSON object before using the professional local fallback. */ }
  }
  return professionalFallback(concept);
}
