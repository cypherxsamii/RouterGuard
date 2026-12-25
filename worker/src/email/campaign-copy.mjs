function fallbackDraft(concept) {
  const message = concept.trim();
  const firstLine = message.split(/[.!?\n]/).map((part) => part.trim()).find(Boolean) || "An update from RouterGuard";
  return { subject: firstLine.replace(/\s+/g, " ").slice(0, 150), message, fallback: true };
}

export function normalizeCampaignAiDraft(raw, concept) {
  if (typeof raw !== "string" || !raw.trim()) return fallbackDraft(concept);
  const cleaned = raw.trim()
    .replace(/^\x60\x60\x60(?:json)?\s*/i, "")
    .replace(/\s*\x60\x60\x60$/, "");
  const candidates = [cleaned];
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) candidates.push(cleaned.slice(firstBrace, lastBrace + 1));
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      const subject = typeof parsed?.subject === "string" ? parsed.subject.trim().replace(/[\r\n]/g, " ").slice(0, 150) : "";
      const message = typeof parsed?.message === "string" ? parsed.message.trim() : "";
      if (subject && message && message.length <= 12000) return { subject, message, fallback: false };
    } catch {
      // Try the extracted JSON object, then fall back to the user's exact text.
    }
  }
  return fallbackDraft(concept);
}
