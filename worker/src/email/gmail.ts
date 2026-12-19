import { createEmailOtp, createPasswordResetEmail, createVerificationEmail } from "./templates";

export interface GmailEnv {
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  GOOGLE_REFRESH_TOKEN: string;
  ROUTERGUARD_FROM_EMAIL: string;
  ROUTERGUARD_LOGO_URL: string;
}

function base64Url(value: string): string {
  return btoa(unescape(encodeURIComponent(value)))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function safeHeader(value: string): string {
  return value.replace(/[\r\n]/g, "").trim();
}

function wrapBase64(value: string): string {
  return value.match(/.{1,76}/g)?.join("\r\n") ?? "";
}

async function gmailFailure(response: Response, stage: "oauth" | "send"): Promise<Error> {
  let providerCode = "unavailable";
  try {
    const body = await response.json() as { error?: string | { status?: string; code?: number } };
    if (typeof body.error === "string") providerCode = body.error.slice(0, 64);
    else if (body.error && typeof body.error === "object") {
      providerCode = String(body.error.status || body.error.code || "provider_error").slice(0, 64);
    }
  } catch { /* Do not log or expose raw provider response bodies. */ }
  console.error("RouterGuard Gmail delivery failed.", { stage, httpStatus: response.status, providerCode });
  return new Error(`Gmail ${stage} failed (HTTP ${response.status}; code ${providerCode}).`);
}

async function getAccessToken(env: GmailEnv): Promise<string> {
  if (!env.GOOGLE_CLIENT_ID?.trim() || !env.GOOGLE_CLIENT_SECRET?.trim() || !env.GOOGLE_REFRESH_TOKEN?.trim()) {
    throw new Error("RouterGuard Gmail delivery is not configured. Add the required Google OAuth Worker secrets.");
  }
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    signal: AbortSignal.timeout(10000),
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      refresh_token: env.GOOGLE_REFRESH_TOKEN,
      grant_type: "refresh_token"
    })
  });
  const data = await response.json() as {
    access_token?: string;
    error?: string;
    error_description?: string;
    error_subtype?: string;
  };
  if (!response.ok || !data.access_token) {
    // Log Google's diagnostic fields only. Never log request bodies or OAuth credentials.
    const diagnostic = {
      httpStatus: response.status,
      providerCode: (data.error || "missing_access_token").slice(0, 64),
      providerSubtype: data.error_subtype?.slice(0, 64) || undefined,
      providerDescription: data.error_description?.replace(/[\\r\\n\\t]/g, " ").slice(0, 180) || undefined
    };
    console.error("RouterGuard Gmail OAuth token refresh failed.", diagnostic);
    throw new Error(`Gmail OAuth token refresh failed (HTTP ${response.status}; code ${diagnostic.providerCode}).`);
  }
  return data.access_token;
}

function logoSource(env: GmailEnv): string {
  // Prefer the single, stable Pages asset URL. Never fetch it during email delivery.
  try {
    const url = new URL(env.ROUTERGUARD_LOGO_URL || "");
    if (url.protocol === "https:" && url.hostname === "router-guard.pages.dev" &&
        !url.port && !url.username && !url.password) return url.toString();
  } catch {
    // Use the self-contained HTML fallback below.
  }
  // Self-contained RouterGuard mark: no network, attachment, or extra secret required.
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="76" height="76" viewBox="0 0 76 76"><rect width="76" height="76" rx="18" fill="#087c75"/><path d="M38 9 60 18v17c0 15-9 25-22 32C25 60 16 50 16 35V18z" fill="#092c57" stroke="#b7f4e7" stroke-width="3"/><path d="m26 38 8 8 17-19" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  return "data:image/svg+xml;base64," + btoa(svg);
}

async function buildMime(
  env: GmailEnv,
  to: string,
  subject: string,
  html: string,
  text: string
): Promise<string> {
  if (!env.ROUTERGUARD_FROM_EMAIL?.trim()) {
    throw new Error("RouterGuard email sender settings are incomplete.");
  }
  const boundary = `rg_${crypto.randomUUID().replace(/-/g, "")}`;
  const brandedHtml = html.replaceAll("cid:routerguard-logo", logoSource(env));
  const message = [
    `From: RouterGuard <${safeHeader(env.ROUTERGUARD_FROM_EMAIL)}>`,
    `To: ${safeHeader(to)}`,
    `Subject: ${safeHeader(subject)}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    wrapBase64(btoa(unescape(encodeURIComponent(text)))),
    `--${boundary}`,
    "Content-Type: text/html; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    wrapBase64(btoa(unescape(encodeURIComponent(brandedHtml)))),
    `--${boundary}--`,
    ""
  ].join("\r\n");
  return base64Url(message);
}

export async function sendSecurityAlert(
  env: GmailEnv,
  input: { to: string; subject: string; heading: string; detail: string; eventTime: string }
): Promise<void> {
  const safe = (value: string) => value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character] ?? character);
  const heading = safe(input.heading);
  const detail = safe(input.detail);
  const eventTime = safe(input.eventTime);
  const fields: Array<[string, string]> = [];
  const extract = (label: string, nextLabels: string) => {
    const pattern = new RegExp(label + ":\\s*(.*?)(?=\\.\\s*(?:" + nextLabels + "):|$)", "i");
    const match = input.detail.match(pattern);
    return match?.[1]?.trim().replace(/\.$/, "") || "";
  };
  const location = extract("Approximate location", "Public IP|Device/browser|Time");
  const publicIp = extract("Public IP", "Device/browser|Time");
  const device = extract("Device/browser", "Time");
  if (location) fields.push(["Approximate location", location]);
  if (publicIp) fields.push(["Public IP address", publicIp]);
  if (device) fields.push(["Device / browser", device]);
  const rows = fields.map(([label, value]) =>
    '<tr><td style="padding:12px 14px;border-bottom:1px solid #25425f;color:#8fa6c0;font-size:12px;width:36%">' + safe(label) +
    '</td><td style="padding:12px 14px;border-bottom:1px solid #25425f;color:#e8f1fb;font-size:13px;line-height:1.6;word-break:break-word">' + safe(value) + '</td></tr>'
  ).join("");
  const detailBlock = fields.length
    ? '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#10243b;border:1px solid #25425f;border-radius:10px;margin:20px 0">' + rows + '</table>'
    : '<p style="font-size:15px;line-height:1.75;color:#aebfd4">' + detail + '</p>';
  const html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>' +
    '<body style="margin:0;padding:32px 12px;background:#071426;font-family:Arial,Helvetica,sans-serif;color:#e8f1fb">' +
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td align="center">' +
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background:#0d1c31;border:1px solid #203b5b;border-radius:18px;overflow:hidden">' +
    '<tr><td style="padding:28px 32px;background:linear-gradient(120deg,#092c57,#064d68 58%,#087c75)"><table role="presentation"><tr>' +
    '<td style="padding-right:14px"><img src="cid:routerguard-logo" width="76" height="76" alt="RouterGuard" style="display:block;width:76px;height:76px;object-fit:contain"></td>' +
    '<td><div style="font-size:23px;font-weight:700;color:#fff">RouterGuard</div><div style="font-size:10px;letter-spacing:2.4px;color:#b7f4e7">SMART NETWORK SECURITY</div></td>' +
    '</tr></table></td></tr><tr><td style="padding:36px 34px 18px">' +
    '<div style="font-size:11px;letter-spacing:2px;color:#57dfc1;font-weight:700">ACCOUNT SECURITY ALERT</div>' +
    '<h1 style="font-size:27px;line-height:1.25;color:#f3f8ff;margin:12px 0 16px">' + heading + '</h1>' +
    '<p style="font-size:14px;line-height:1.7;color:#aebfd4">RouterGuard detected the following account-security activity:</p>' +
    detailBlock +
    '<table role="presentation" width="100%" style="background:#10243b;border:1px solid #25425f;border-radius:10px;margin:20px 0"><tr><td style="padding:16px 18px">' +
    '<div style="font-size:10px;letter-spacing:1.5px;color:#8fa6c0">EVENT TIME · UTC</div><div style="font-size:14px;color:#e8f1fb;margin-top:7px">' + eventTime + '</div>' +
    '</td></tr></table><p style="font-size:13px;line-height:1.7;color:#d5e2ef">If you did not perform this action, reset your password and review your account security immediately.</p>' +
    '<p style="font-size:12px;line-height:1.7;color:#8298b2">Network location is approximate and may be affected by VPNs or mobile networks. This alert never contains passwords, authenticator codes, backup codes, or recovery links.</p></td></tr>' +
    '<tr><td style="padding:22px 34px 28px;border-top:1px solid #1e3550"><p style="font-size:11px;color:#7f96b0">RouterGuard · Privacy-first network visibility and router security</p>' +
    '<p style="font-size:10px;color:#617b98">Automated security message. Please do not reply.</p></td></tr></table>' +
    '<p style="font-size:10px;color:#5f7895">© RouterGuard · Secure your network. Protect your privacy.</p></td></tr></table></body></html>';
  const text = "RouterGuard — " + input.heading + "\n\n" + input.detail + "\n\nEvent time: " + input.eventTime + " UTC\n\nIf this was not you, secure your account immediately. This alert never contains credentials or recovery codes.";
  const raw = await buildMime(env, input.to, input.subject, html, text);
  const token = await getAccessToken(env);
  const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: { authorization: "Bearer " + token, "content-type": "application/json" },
    body: JSON.stringify({ raw }),
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw await gmailFailure(response, "send");
}

export async function sendBrandedGmail(
  env: GmailEnv,
  input: { to: string; kind: "verify" | "reset"; actionUrl: string; recipientName?: string; expiryMinutes: number }
): Promise<void> {
  const email = input.kind === "verify"
    ? createVerificationEmail(input)
    : createPasswordResetEmail(input);
  const raw = await buildMime(env, input.to, email.subject, email.html, email.text);
  const token = await getAccessToken(env);
  const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json"
    },
    body: JSON.stringify({ raw }),
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) {
    throw await gmailFailure(response, "send");
  }
}

export async function sendBrandedOtpGmail(
  env: GmailEnv,
  input: { to: string; otp: string; recipientName?: string; expiryMinutes: number }
): Promise<void> {
  const email = createEmailOtp(input);
  const raw = await buildMime(env, input.to, email.subject, email.html, email.text);
  const token = await getAccessToken(env);
  const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: { authorization: "Bearer " + token, "content-type": "application/json" },
    body: JSON.stringify({ raw }),
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw await gmailFailure(response, "send");
}
