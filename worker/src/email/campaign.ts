export interface CampaignDraft { subject: string; html: string; text: string; }

function normalizeEmailSecurityMarkup(value: string): string {
  return value
    .replace(/&#(x[0-9a-f]+|[0-9]+);?/gi, (_match, code: string) => {
      const point = code[0].toLowerCase() === "x" ? Number.parseInt(code.slice(1), 16) : Number.parseInt(code, 10);
      return Number.isFinite(point) && point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : " ";
    })
    .replace(/\\\\([0-9a-f]{1,6})\\s?/gi, (_match, code: string) => {
      const point = Number.parseInt(code, 16);
      return Number.isFinite(point) && point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : " ";
    })
    .replace(/\\\\([^\\r\\n])/g, "$1")
    .replace(/&colon;/gi, ":")
    .replace(/&tab;|&newline;/gi, (entity) => entity.toLowerCase() === "&tab;" ? "\t" : "\n");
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
  const text = html.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi," ").replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi," ").replace(/<\/(?:p|div|h[1-6]|tr|li|br)>/gi,"\n").replace(/<[^>]*>/g," ").replace(/&nbsp;/gi," ").replace(/&amp;/gi,"&").replace(/&lt;/gi,"<").replace(/&gt;/gi,">").replace(/&quot;/gi,'"').replace(/&#39;/gi,"'").replace(/[ \t]+/g," ").replace(/\n\s*\n+/g,"\n").trim();
  return { subject, html, text: text.slice(0,20000) || subject };
}
