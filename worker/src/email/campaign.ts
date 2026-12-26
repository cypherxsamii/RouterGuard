export interface CampaignDraft { subject: string; html: string; text: string; }

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character] ?? character);
}

function linkify(value: string): string {
  const pattern = /https?:\/\/[^\s<>"']+/gi;
  let output = "";
  let cursor = 0;
  for (const match of value.matchAll(pattern)) {
    const raw = match[0], index = match.index ?? 0;
    output += escapeHtml(value.slice(cursor, index));
    const trailing = raw.match(/[),.!?;:]+$/)?.[0] ?? "";
    const candidate = trailing ? raw.slice(0, -trailing.length) : raw;
    try {
      const parsed = new URL(candidate);
      if ((parsed.protocol === "https:" || parsed.protocol === "http:") && !parsed.username && !parsed.password) {
        output += '<a href="' + escapeHtml(parsed.toString()) + '" style="display:inline-block;margin:5px 4px;padding:11px 17px;border-radius:7px;background:#087c75;color:#fff;font-size:13px;font-weight:bold;text-decoration:none">Open link →</a>';
      } else output += escapeHtml(candidate);
    } catch { output += escapeHtml(candidate); }
    output += escapeHtml(trailing);
    cursor = index + raw.length;
  }
  return output + escapeHtml(value.slice(cursor));
}

function formatInline(value: string): string {
  return value.split(/(\*\*.+?\*\*)/g).map((part) =>
    part.startsWith("**") && part.endsWith("**")
      ? "<strong>" + linkify(part.slice(2, -2)) + "</strong>"
      : linkify(part)
  ).join("");
}

function contactActions(body: string, subject: string): string {
  const phoneMatch = body.match(/(?:\+\d[\d\s().-]{7,}\d|\b03\d{9}\b)/);
  const rawPhone = phoneMatch?.[0].replace(/\D/g, "") ?? "";
  const phone = rawPhone.startsWith("03") && rawPhone.length === 11 ? "92" + rawPhone.slice(1) : rawPhone;
  const emailMatch = body.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  const actions: string[] = [];
  if (phone.length >= 8 && phone.length <= 15) {
    actions.push('<a href="https://wa.me/' + phone + '" style="display:inline-block;margin:6px 5px;padding:13px 20px;border-radius:8px;background:#168a52;color:#fff;font-size:14px;font-weight:bold;text-decoration:none">Chat on WhatsApp</a>');
  }
  const brandEmail = "routerguard.official@gmail.com";
  actions.push('<a href="mailto:' + brandEmail + '?subject=' + encodeURIComponent(subject) + '" style="display:inline-block;margin:6px 5px;padding:13px 20px;border-radius:8px;background:#1769aa;color:#fff;font-size:14px;font-weight:bold;text-decoration:none">Email RouterGuard</a>');
  if (emailMatch && emailMatch[0].toLowerCase() !== brandEmail) {
    actions.push('<a href="mailto:' + escapeHtml(emailMatch[0]) + '?subject=' + encodeURIComponent(subject) + '" style="display:inline-block;margin:6px 5px;padding:13px 20px;border-radius:8px;background:#315b83;color:#fff;font-size:14px;font-weight:bold;text-decoration:none">Additional contact</a>');
  }
  return actions.length ? '<table role="presentation" cellspacing="0" cellpadding="0" style="margin:22px 0 4px"><tr><td>' + actions.join("") + '</td></tr></table>' : "";
}

function renderBody(body: string, insertAfterFirstParagraph = ""): string {
  const blocks: string[] = [];
  let paragraph: string[] = [], list: string[] = [], inserted = false;
  const flushParagraph = () => {
    if (!paragraph.length) return;
    blocks.push('<p style="margin:0 0 16px;color:#c3d1e2;font-size:15px;line-height:1.8">' + paragraph.map(formatInline).join("<br>") + "</p>");
    paragraph = [];
    if (!inserted && insertAfterFirstParagraph) { blocks.push(insertAfterFirstParagraph); inserted = true; }
  };
  const flushList = () => {
    if (!list.length) return;
    blocks.push('<ul style="margin:0 0 18px;padding-left:22px;color:#c3d1e2;font-size:15px;line-height:1.8">' + list.map((item) => "<li style=\"padding:3px 0\">" + linkify(item) + "</li>").join("") + "</ul>");
    list = [];
  };
  for (const raw of body.replace(/\r/g, "").split("\n")) {
    const line = raw.trim();
    if (!line) { flushParagraph(); flushList(); continue; }
    const heading = line.match(/^#{1,3}\s+(.+)$/) || line.match(/^\*\*(.{2,90})\*\*$/);
    if (heading) {
      flushParagraph(); flushList();
      blocks.push('<h2 style="margin:25px 0 11px;color:#f3f8ff;font-size:19px;line-height:1.35">' + escapeHtml(heading[1].replace(/\*\*/g, "")) + "</h2>");
    } else if (/^(?:[-•])\s+/.test(line)) {
      flushParagraph();
      list.push(line.replace(/^(?:[-•])\s+/, ""));
    } else {
      flushList();
      paragraph.push(line);
    }
  }
  flushParagraph(); flushList();
  return blocks.join("");
}

export function composeCampaign(message: string, suppliedSubject?: string, activationKey?: string, design: { badgeAngle?: number; badgeSize?: number; badgePosition?: string; badgeX?: number; badgeY?: number; imageUrl?: string } = {}): CampaignDraft {
  const body = message.trim();
  if (!body || body.length > 12000) throw new Error("Write a message between 1 and 12,000 characters.");
  const key = activationKey?.trim() || "";
  if (key && key.length > 180) throw new Error("Activation key is invalid.");
  const safeKey = escapeHtml(key);
  const first = body.split(/[.!?\n]/).map((part) => part.trim()).find(Boolean) || "An update from RouterGuard";
  const subject = (suppliedSubject?.trim() || (key ? "Your RouterGuard activation key" : first)).replace(/\s+/g, " ").slice(0, 150);
  const discount = body.match(/\b(\d{1,2}(?:\.\d{1,2})?\s*%\s*(?:off|discount)?)/i)?.[1]?.replace(/\s+/g, " ").trim();
  const couponMatch = body.match(/(?:coupon|promo(?:tion)?|discount)\s*(?:code)?\s*(?:(?:is|hai|ha|h[ae]y|:|=|-|#)\s*)+([A-Z0-9][A-Z0-9_-]{3,31})/i)
    || body.match(/(?:coupon|promo(?:tion)?|discount)\s+(?:code\s+)?([A-Z0-9][A-Z0-9_-]{3,31})/i)
    || body.match(/\b(?:use|enter|apply)\s+(?:the\s+)?(?:code\s+)?([A-Z0-9][A-Z0-9_-]{3,31})\b/i);
  const highlightedCode = key || couponMatch?.[1] || "";
  const codeLabel = key ? "YOUR ACTIVATION KEY" : "YOUR COUPON CODE";
  const codeValue = key ? safeKey : escapeHtml(highlightedCode);
  const requestedAngle = Number.isFinite(design.badgeAngle) ? Math.max(-90, Math.min(90, Number(design.badgeAngle))) : -45;
  const badgeAngle = Math.round(requestedAngle / 15) * 15;
  const badgeSize = Number.isFinite(design.badgeSize) ? Math.max(8, Math.min(18, Number(design.badgeSize))) : 10;
  const badgePosition = design.badgePosition === "right" ? "right" : "left";
  const badgeY = Number.isFinite(design.badgeY) ? Math.max(0, Math.min(100, Number(design.badgeY))) : 50;
  const badgeVAlign = badgeY < 34 ? "top" : badgeY > 66 ? "bottom" : "middle";
  const ribbonSize = Math.round(Math.max(8, Math.min(18, badgeSize)) * 8);
  let imageUrl = "";
  if (typeof design.imageUrl === "string" && design.imageUrl.trim()) { try { const parsed = new URL(design.imageUrl.trim()); if (parsed.protocol === "https:" && !parsed.username && !parsed.password) imageUrl = parsed.toString(); } catch { /* Ignore unsafe image URLs. */ } }
  const offerImage = imageUrl ? '<img src="' + escapeHtml(imageUrl) + '" alt="Campaign artwork" style="display:block;width:100%;max-width:360px;height:auto;margin:0 auto 18px;border-radius:10px">' : "";
  const angleAsset = badgeAngle === -45 ? "routerguard-special-offer-ribbon.png" : "routerguard-special-offer-ribbon-" + (badgeAngle < 0 ? "minus-" + Math.abs(badgeAngle) : "plus-" + badgeAngle) + ".png";
  const ribbonImage = '<img src="https://router-guard.pages.dev/'+angleAsset+'" width="'+ribbonSize+'" height="'+ribbonSize+'" alt="SPECIAL OFFER" title="SPECIAL OFFER" style="display:block;width:'+ribbonSize+'px;height:'+ribbonSize+'px;border:0">';
  const ribbonCell = '<td width="'+Math.max(76,ribbonSize+12)+'" valign="'+badgeVAlign+'" align="center" style="padding:4px 3px">'+ribbonImage+'</td>';
  const cardTable = '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:430px;margin:0 auto;background:#102b43;border:2px dashed #42cbb4;border-radius:16px"><tr><td align="center" style="padding:28px 18px 22px">' +
      offerImage +
      (discount ? '<div style="font-size:34px;line-height:1.15;font-weight:800;color:#fff;margin:8px 0 6px">' + escapeHtml(discount) + '</div>' : '') +
      '<div style="font-size:11px;letter-spacing:2px;color:#91b8c9;font-weight:bold;margin:5px 0 12px">' + codeLabel + '</div><div style="display:inline-block;padding:13px 20px;background:#f5f8fc;border:1px solid #b6d9e0;border-radius:8px;color:#102d43;font-family:Consolas,monospace;font-size:21px;font-weight:800;letter-spacing:2px;word-break:break-all">' + codeValue + '</div><div style="font-size:11px;color:#9fb7c8;margin-top:13px">Copy the code and apply it at checkout</div></td></tr></table>';
  const offerCard = highlightedCode
    ? '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:26px 0 28px"><tr>' + (badgePosition === "left" ? ribbonCell + '<td valign="middle" style="padding:0 4px">' + cardTable + '</td>' : '<td valign="middle" style="padding:0 4px">' + cardTable + '</td>' + ribbonCell) + '</tr></table>'
    : offerImage ? '<div style="margin:22px auto 26px;text-align:center">' + offerImage + '</div>' : "";
  const html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:28px 12px;background:#071426;font-family:Arial,Helvetica,sans-serif;color:#e8f1fb"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;background:#0d1c31;border:1px solid #25415e;border-radius:16px;overflow:hidden"><tr><td style="padding:27px 30px;background:linear-gradient(120deg,#092c57,#064d68 58%,#087c75)"><table role="presentation" cellspacing="0" cellpadding="0"><tr><td style="vertical-align:middle;padding-right:14px"><img src="cid:routerguard-logo" width="58" height="58" alt="RouterGuard" style="display:block;width:58px;height:58px;object-fit:contain;border:0"></td><td style="vertical-align:middle"><div style="font-size:24px;font-weight:bold;color:#fff">RouterGuard</div><div style="font-size:10px;letter-spacing:2px;color:#b7f4e7;margin-top:5px">SMART NETWORK SECURITY</div></td></tr></table></td></tr><tr><td style="padding:32px 30px"><div style="font-size:10px;letter-spacing:2px;color:#57dfc1;font-weight:bold;margin-bottom:10px">OFFICIAL ROUTERGUARD UPDATE</div><h1 style="font-size:25px;line-height:1.3;color:#f2f7ff;margin:0 0 20px">' + escapeHtml(subject) + '</h1>' + renderBody(body, offerCard) + contactActions(body, subject) + '<div style="margin-top:28px;padding-top:18px;border-top:1px solid #233951;color:#8298b2;font-size:11px;line-height:1.6">RouterGuard · Secure your network. Protect your privacy.</div></td></tr></table></td></tr></table></body></html>';
  return { subject, html, text: body + (key ? "\n\nActivation key: " + key : "") };
}


function normalizeEmailSecurityMarkup(value: string): string {
  return value
    .replace(/&#(x[0-9a-f]+|[0-9]+);?/gi, (_match, code: string) => {
      const point = code[0].toLowerCase() === "x" ? Number.parseInt(code.slice(1), 16) : Number.parseInt(code, 10);
      return Number.isFinite(point) && point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : " ";
    })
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
