import { connect } from "cloudflare:sockets";
import { createEmailOtp, createPasswordResetEmail, createVerificationEmail } from "./templates";
import type { CampaignDraft } from "./campaign";

export interface GmailEnv {
  GOOGLE_APP_PASSWORD: string;
  ROUTERGUARD_FROM_EMAIL: string;
  ROUTERGUARD_LOGO_URL: string;
}

const SMTP_OPERATION_TIMEOUT_MS = 10_000;

/** SMTP accepted the DATA command, but the final server acknowledgement was not observed. */
export class SmtpDeliveryOutcomeUnknownError extends Error {
  constructor() {
    super("Gmail SMTP delivery outcome is unknown after DATA; do not retry automatically.");
    this.name = "SmtpDeliveryOutcomeUnknownError";
  }
}

function withSmtpTimeout<T>(operation: Promise<T>, label: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Gmail SMTP " + label + " timed out.")), SMTP_OPERATION_TIMEOUT_MS);
    operation.then(
      (value) => { clearTimeout(timeout); resolve(value); },
      (error) => { clearTimeout(timeout); reject(error); }
    );
  });
}

function safeHeader(value: string): string {
  return value.replace(/[\r\n]/g, "").trim();
}

function wrapBase64(value: string): string {
  return value.match(/.{1,76}/g)?.join("\r\n") ?? "";
}

class SmtpSession {
  private buffer = "";
  private readonly reader: ReadableStreamDefaultReader<Uint8Array>;
  private readonly writer: WritableStreamDefaultWriter<Uint8Array>;
  private readonly decoder = new TextDecoder();
  private readonly encoder = new TextEncoder();

  constructor(socket: ReturnType<typeof connect>) {
    this.reader = socket.readable.getReader();
    this.writer = socket.writable.getWriter();
  }

  async readResponse(): Promise<string> {
    let response = "";
    while (true) {
      while (!this.buffer.includes("\r\n")) {
        const part = await withSmtpTimeout(this.reader.read(), "response");
        if (part.done) throw new Error("Gmail SMTP connection closed unexpectedly.");
        this.buffer += this.decoder.decode(part.value, { stream: true });
      }
      const at = this.buffer.indexOf("\r\n");
      const line = this.buffer.slice(0, at);
      this.buffer = this.buffer.slice(at + 2);
      response += line + "\n";
      if (/^\d{3} /.test(line)) return response;
    }
  }

  async command(command: string, expected: number[]): Promise<string> {
    await withSmtpTimeout(this.writer.write(this.encoder.encode(command + "\r\n")), "write");
    const response = await this.readResponse();
    const code = Number(response.slice(0, 3));
    if (!expected.includes(code)) throw new Error("Gmail SMTP rejected a command (code " + code + ").");
    return response;
  }

  async close(): Promise<void> {
    try { await this.reader.cancel(); } catch { /* best effort */ }
    try { await this.writer.close(); } catch { /* best effort */ }
  }
}

async function sendSmtp(env: GmailEnv, to: string, raw: string): Promise<void> {
  if (!env.GOOGLE_APP_PASSWORD?.trim()) {
    throw new Error("RouterGuard Gmail SMTP is not configured. Add GOOGLE_APP_PASSWORD to Worker Secrets.");
  }
  const socket = connect({ hostname: "smtp.gmail.com", port: 465 }, { secureTransport: "on", allowHalfOpen: false });
  const smtp = new SmtpSession(socket);
  try {
    const greeting = await smtp.readResponse();
    if (!greeting.startsWith("220")) throw new Error("Gmail SMTP greeting failed.");
    await smtp.command("EHLO routerguard.noreplylumichatai.workers.dev", [250]);
    await smtp.command("AUTH LOGIN", [334]);
    await smtp.command(btoa(env.ROUTERGUARD_FROM_EMAIL), [334]);
    await smtp.command(btoa(env.GOOGLE_APP_PASSWORD.replace(/\s/g, "")), [235]);
    await smtp.command("MAIL FROM:<" + safeHeader(env.ROUTERGUARD_FROM_EMAIL) + ">", [250]);
    await smtp.command("RCPT TO:<" + safeHeader(to) + ">", [250, 251]);
    await smtp.command("DATA", [354]);
    const message = raw.replace(/\r?\n/g, "\r\n").replace(/^\./gm, "..");
    try {
      await smtp.command(message + "\r\n.", [250]);
    } catch (error) {
      // An explicit 4xx/5xx response is a confirmed rejection. A write/read
      // failure after DATA may happen after Gmail accepted the message.
      if (error instanceof Error && /^Gmail SMTP rejected a command \(code \d{3}\)\./.test(error.message)) throw error;
      throw new SmtpDeliveryOutcomeUnknownError();
    }
    // A 250 after DATA means Gmail accepted the message. QUIT is cleanup only;
    // its failure must never turn an accepted message into a retryable failure.
    try { await smtp.command("QUIT", [221]); } catch { /* accepted delivery; best-effort SMTP shutdown */ }
  } finally {
    await smtp.close();
    try { socket.close(); } catch { /* best effort */ }
  }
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
  text: string,
  replyTo?: string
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
    ...(replyTo ? [`Reply-To: ${safeHeader(replyTo)}`] : []),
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
  return message;
}

export async function sendCampaignGmail(env: GmailEnv, to: string, draft: CampaignDraft): Promise<void> {
  const raw = await buildMime(env, to, draft.subject, draft.html, draft.text);
  await sendSmtp(env, to, raw);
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
  const location = extract("Approximate location", "(?:Admin action )?Public IP|Device/browser|Time");
  const publicIp = extract("(?:Admin action )?Public IP", "Approximate location|Device/browser|Time");
  const device = extract("Device/browser", "Time");
  if (location) fields.push(["Approximate location", location]);
  if (publicIp) fields.push(["Public IP address", publicIp]);
  if (device) fields.push(["Device / browser", device]);
  // Keep the actual account event and any admin-provided reason visible above
  // the metadata table instead of replacing the event description with IP data.
  const summary = input.detail.split(/\.\s*(?=(?:Approximate location|(?:Admin action )?Public IP|Device\/browser|Time):)/i)[0].trim();
  const rows = fields.map(([label, value]) =>
    '<tr><td style="padding:12px 14px;border-bottom:1px solid #25425f;color:#8fa6c0;font-size:12px;width:36%">' + safe(label) +
    '</td><td style="padding:12px 14px;border-bottom:1px solid #25425f;color:#e8f1fb;font-size:13px;line-height:1.6;word-break:break-word">' + safe(value) + '</td></tr>'
  ).join("");
  const summaryBlock = '<p style="font-size:15px;line-height:1.75;color:#aebfd4">' + safe(summary || input.detail) + '</p>';
  const detailBlock = fields.length
    ? summaryBlock + '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#10243b;border:1px solid #25425f;border-radius:10px;margin:20px 0">' + rows + '</table>'
    : summaryBlock;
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
  await sendSmtp(env, input.to, raw);
}

export async function sendSupportRequest(
  env: GmailEnv,
  input: { to: string; replyTo: string; subject: string; kind: "plan" | "contact" | "report"; reason: string; requestId: string }
): Promise<void> {
  const safe = (value: string) => value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character] ?? character);
  const label = input.kind === "report" ? "USER REPORT" : input.kind === "plan" ? "PLAN INQUIRY" : "SUPPORT INQUIRY";
  const html = '<!doctype html><html><body style="margin:0;padding:28px;background:#071426;font-family:Arial,sans-serif;color:#e8f1fb"><table role="presentation" width="100%" style="max-width:620px;margin:auto;background:#0d1c31;border:1px solid #25425f;border-radius:16px"><tr><td style="padding:26px;background:#092c57"><strong style="font-size:22px;color:#fff">RouterGuard</strong><div style="font-size:10px;letter-spacing:2px;color:#b7f4e7;margin-top:5px">SECURE SUPPORT DESK</div></td></tr><tr><td style="padding:30px"><div style="font-size:11px;letter-spacing:2px;color:#57dfc1;font-weight:bold">' + label + '</div><h1 style="font-size:24px;color:#fff">' + safe(input.subject) + '</h1><p style="color:#8fa6c0;font-size:12px">From verified RouterGuard account</p><p style="color:#57dfc1;font-size:12px">Account email: <a style="color:#fff" href="mailto:' + safe(input.replyTo) + '">' + safe(input.replyTo) + '</a></p><div style="white-space:pre-wrap;line-height:1.7;background:#10243b;border:1px solid #25425f;border-radius:10px;padding:18px;color:#e8f1fb">' + safe(input.reason) + '</div><p style="font-size:11px;color:#7890aa;margin-top:22px">Request ID: ' + safe(input.requestId) + '</p></td></tr></table></body></html>';
  const text = "RouterGuard " + label + "\nSubject: " + input.subject + "\nVerified account email: " + input.replyTo + "\n\n" + input.reason + "\n\nRequest ID: " + input.requestId;
  const raw = await buildMime(env, input.to, "[RouterGuard " + label + "] " + input.subject, html, text, input.replyTo);
  await sendSmtp(env, input.to, raw);
}

export async function sendBrandedGmail(
  env: GmailEnv,
  input: { to: string; kind: "verify" | "reset"; actionUrl: string; recipientName?: string; expiryMinutes: number }
): Promise<void> {
  const email = input.kind === "verify"
    ? createVerificationEmail(input)
    : createPasswordResetEmail(input);
  const raw = await buildMime(env, input.to, email.subject, email.html, email.text);
  await sendSmtp(env, input.to, raw);
}

export async function sendBrandedOtpGmail(
  env: GmailEnv,
  input: { to: string; otp: string; recipientName?: string; expiryMinutes: number }
): Promise<void> {
  const email = createEmailOtp(input);
  const raw = await buildMime(env, input.to, email.subject, email.html, email.text);
  await sendSmtp(env, input.to, raw);
}
