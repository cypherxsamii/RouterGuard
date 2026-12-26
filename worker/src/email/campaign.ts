export interface CampaignDraft { subject: string; html: string; text: string; }

function normalizeEmailSecurityMarkup(value: string): string {
  return value
    .replace(/&#(x[0-9a-f]+|[0-9]+);?/gi, (_match, code: string) => {
      const point = code[0].toLowerCase() === "x" ? Number.parseInt(code.slice(1), 16) : Number.parseInt(code, 10);
      return Number.isFinite(point) && point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : " ";
    })
    .replace(/\\([0-9a-f]{1,6})\s?/gi, (_match, code: string) => {
      const point = Number.parseInt(code, 16);
      return Number.isFinite(point) && point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : " ";
    })
    .replace(/\\([^\r\n])/g, "$1")
    .replace(/&colon;/gi, ":")
    .replace(/&tab;|&newline;/gi, (entity) => entity.toLowerCase() === "&tab;" ? "\t" : "\n");
}

function decodePlainTextEntities(value: string): string {
  return value.replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/&#(x[0-9a-f]+|[0-9]+);/gi, (_match, code: string) => {
    const point = code[0].toLowerCase() === "x" ? Number.parseInt(code.slice(1), 16) : Number.parseInt(code, 10);
    return Number.isFinite(point) && point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : " ";
  });
}

/** Builds a readable plain-text alternative while preserving the original HTML for delivery. */
function createPlainTextAlternative(html: string): string {
  const readable = html
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (_match, attributes: string, content: string) => {
      const href = attributes.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const url = href?.[1] ?? href?.[2] ?? href?.[3] ?? "";
      const label = content.replace(/<img\b([^>]*)>/gi, (_imageMatch, imageAttributes: string) => { const alt = imageAttributes.match(/\balt\s*=\s*(?:"([^"]*)"|\'([^\']*)\'|([^\s>]+))/i); return alt?.[1] ?? alt?.[2] ?? alt?.[3] ?? " "; }).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
      if (!url || url.startsWith("#") || url.toLowerCase().startsWith("mailto:")) return label;
      if (!label) return url;
      return label.includes(url) ? label : label + " (" + url + ")";
    })
    .replace(/<img\b([^>]*)>/gi, (_match, attributes: string) => {
      const alt = attributes.match(/\balt\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      return alt?.[1] ?? alt?.[2] ?? alt?.[3] ?? " ";
    })
    .replace(/<br\b[^>]*>|<\/(?:p|div|h[1-6]|tr|li|blockquote|table)>/gi, "\n")
    .replace(/<\/(?:td|th)>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
  return decodePlainTextEntities(readable);
}

/** Validates a user-authored email document without adding or redesigning its layout. */
export function composeCustomCampaign(htmlInput: string, suppliedSubject?: string): CampaignDraft {
  const html = htmlInput.trim();
  if (!html || html.length > 100000) throw new Error("Paste an HTML email between 1 and 100,000 characters.");
  if (!/<html[\s>]/i.test(html) || !/<body[\s>]/i.test(html)) throw new Error("Paste a complete HTML email document containing html and body tags.");
  const decodedSecurityMarkup = normalizeEmailSecurityMarkup(html);
  const compactSecurityMarkup = decodedSecurityMarkup.replace(/[\u0000-\u0020]+/g, "");
  if (/<\s*script\b|<\s*iframe\b|<\s*object\b|<\s*embed\b|<\s*form\b|<\s*meta\b[^>]*http-equiv\s*=|\son[a-z]+\s*=|(?:javascript|vbscript|data|file|blob)\s*:/i.test(decodedSecurityMarkup) || /(?:javascript|vbscript|data|file|blob):/i.test(compactSecurityMarkup) || /expression\s*\(/i.test(decodedSecurityMarkup)) {
    throw new Error("This email contains active JavaScript or unsafe HTML. Email clients block JavaScript; remove scripts, event handlers and javascript: URLs, then preview again.");
  }
  const subject = (suppliedSubject?.trim() || "An update from RouterGuard").replace(/[\r\n]+/g, " ").slice(0,150);
  const text = createPlainTextAlternative(html);
  return { subject, html, text: text.slice(0,20000) || subject };
}
