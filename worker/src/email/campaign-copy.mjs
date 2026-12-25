function hasRomanUrdu(value) {
  return /\\b(?:hai|ha|hy|isy|is|my|meri|mera|liye|k|tak|rahy|rhy|kr|kry|or|ma|mein|ap|aap|ko|ki|ka|kay|bhi|jo|ye|yeh|bohat|acha|karo|kro|bna|bana|chahiye|wala|wali|hoga|hog[aie]|isy|isey)\\b/i.test(value)
    || /\\b(?:k\\s+liye|tak\\s+valid|new\\s+year\\s+k)\\b/i.test(value);
}

function professionalFallback(concept) {
  const source = concept.trim();
  const lower = source.toLowerCase();
  const codeMatch = source.match(/(?:coupon|promo(?:tion)?|discount)\\s*(?:code)?\\s*(?:(?:is|hai|ha|h[ae]y|:|=|-|#)\\s*)+([A-Z0-9][A-Z0-9_-]{3,31})/i)
    || source.match(/(?:coupon|promo(?:tion)?|discount)\\s+(?:code\\s+)?([A-Z0-9][A-Z0-9_-]{3,31})/i);
  const code = codeMatch?.[1] || "";
  const discount = source.match(/\\b(\\d{1,2}(?:\\.\\d{1,2})?\\s*%\\s*(?:off|discount)?)\\b/i)?.[1]?.replace(/\\s+/g," ") || "";
  const date = source.match(/\\b(\\d{1,2}\\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?))\\b/i)?.[1] || "";
  const isOffer = /coupon|promo|discount|offer|save|%\\s*off/i.test(lower);
  const isSecurity = /security|suspicious|protect|privacy|incident|maintenance/i.test(lower);
  const isRelease = /release|launch|new feature|update|dashboard/i.test(lower);
  const subject = isOffer ? "Enjoy a special RouterGuard offer"
    : isSecurity ? "An important RouterGuard security update"
    : isRelease ? "Discover what's new in RouterGuard"
    : "An update from RouterGuard";
  const lines = ["Hello RouterGuard community,", ""];
  if (isOffer && discount && code) {
    lines.push("We’re pleased to share an exclusive RouterGuard offer. Save " + discount + " when you use coupon code " + code + " at checkout.");
    if (date) lines.push("", "This offer is valid until " + date + ".");
    lines.push("", "Enter the coupon code during checkout to redeem your discount.");
  } else if (isOffer && discount) {
    lines.push("We’re pleased to share a RouterGuard offer: save " + discount + ".");
    if (date) lines.push("", "The offer is valid until " + date + ".");
  } else if (isOffer && code) {
    lines.push("We’re pleased to share a special RouterGuard offer. Use coupon code " + code + " at checkout.");
    if (date) lines.push("", "This offer is valid until " + date + ".");
  } else if (isSecurity) {
    lines.push("We’re contacting you with an important security and privacy update from RouterGuard.", "", "Please review the latest information in your RouterGuard account and follow any verified instructions provided there.");
  } else if (isRelease) {
    lines.push("We’re pleased to let you know that a new RouterGuard update is available.", "", "Sign in to your account to review the latest product information and available improvements.");
  } else {
    lines.push("We’re getting in touch with an update from RouterGuard.", "", "Please sign in to your account for the latest verified information.");
  }
  lines.push("", "Thank you for being part of the RouterGuard community.", "", "Best regards,", "The RouterGuard Team");
  return { subject, message: lines.join("\\n").slice(0,12000), fallback:true };
}

function isUnrewrittenDraft(subject, message, concept) {
  const normalize = (value) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const source = normalize(concept);
  return hasRomanUrdu(subject) || hasRomanUrdu(message) || normalize(message) === source || normalize(subject) === source || (source.length > 35 && normalize(message).includes(source));
}

export function normalizeCampaignAiDraft(raw, concept) {
  if (typeof raw !== "string" || !raw.trim()) return professionalFallback(concept);
  const cleaned = raw.trim().replace(/^\x60\x60\x60(?:json)?\\s*/i, "").replace(/\\s*\x60\x60\x60$/, "");
  const candidates = [cleaned];
  const firstBrace = cleaned.indexOf("{"), lastBrace = cleaned.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) candidates.push(cleaned.slice(firstBrace, lastBrace + 1));
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      const subject = typeof parsed?.subject === "string" ? parsed.subject.trim().replace(/[\\r\\n]/g, " ").slice(0,150) : "";
      const message = typeof parsed?.message === "string" ? parsed.message.trim() : "";
      if (subject && message && message.length <= 12000 && !isUnrewrittenDraft(subject,message,concept)) return {subject,message,fallback:false};
    } catch { /* Try extracted JSON, then the English factual fallback. */ }
  }
  return professionalFallback(concept);
}
