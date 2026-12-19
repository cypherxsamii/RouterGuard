export interface CampaignDraft { subject: string; html: string; text: string; }
function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" })[character] ?? character);
}
export function composeCampaign(message: string, suppliedSubject?: string, activationKey?: string): CampaignDraft {
  const body = message.trim();
  if (!body || body.length > 12000) throw new Error("Write a message between 1 and 12,000 characters.");
  const key = activationKey?.trim() || "";
  if (key && key.length > 180) throw new Error("Activation key is invalid.");
  const first = body.split(/[.!?\n]/).map((part) => part.trim()).find(Boolean) || "An update from RouterGuard";
  const subject = (suppliedSubject?.trim() || (key ? "Your RouterGuard activation key" : first)).replace(/[\r\n]/g, " ").slice(0, 150);
  const safeBody = escapeHtml(body);
  const paragraphs = safeBody.split(/\n\s*\n/).map((part) => '<p style="margin:0 0 16px;color:#c3d1e2;font-size:15px;line-height:1.8;white-space:pre-wrap">' + part.replace(/\n/g, "<br>") + "</p>").join("");
  const keyBlock = key ? '<div style="margin:24px 0;padding:20px;background:#102d3c;border:1px solid #28766e;border-radius:12px"><div style="font-size:11px;letter-spacing:1.5px;color:#80e5d0;font-weight:bold;margin-bottom:10px">YOUR ACTIVATION KEY</div><code style="display:block;color:#fff;font-size:18px;line-height:1.6;word-break:break-all">' + escapeHtml(key) + '</code></div>' : "";
  const linked = safeBody.replace(/https?:\/\/[^\s<]+/g, (url) => '<a href="' + url.replace(/&amp;/g,"&") + '" style="color:#62dfc5;text-decoration:underline">' + url + "</a>");
  const content = linked.split(/\n\s*\n/).map((part) => '<p style="margin:0 0 16px;color:#c3d1e2;font-size:15px;line-height:1.8;white-space:pre-wrap">' + part.replace(/\n/g,"<br>") + "</p>").join("");
  const html = '<!doctype html><html><body style="margin:0;padding:28px 12px;background:#071426;font-family:Arial,sans-serif"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center"><table role="presentation" width="100%" style="max-width:620px;background:#0d1c31;border:1px solid #25415e;border-radius:16px;overflow:hidden"><tr><td style="padding:25px 30px;background:#0b3856;color:#fff"><div style="font-size:24px;font-weight:bold">RouterGuard</div><div style="font-size:10px;letter-spacing:2px;color:#9ce8db;margin-top:5px">SMART NETWORK SECURITY</div></td></tr><tr><td style="padding:32px 30px"><h1 style="font-size:25px;line-height:1.3;color:#f2f7ff;margin:0 0 22px">' + escapeHtml(subject) + '</h1>' + content + keyBlock + '<div style="margin-top:28px;padding-top:18px;border-top:1px solid #233951;color:#8298b2;font-size:11px;line-height:1.6">RouterGuard · Secure your network. Protect your privacy.</div></td></tr></table></td></tr></table></body></html>';
  return { subject, html, text: body + (key ? "\n\nActivation key: " + key : "") };
}
