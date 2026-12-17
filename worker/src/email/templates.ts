export interface BrandedEmail {
  subject: string;
  html: string;
  text: string;
  inlineLogoContentId: "routerguard-logo";
}

interface EmailActionInput {
  recipientName?: string;
  actionUrl: string;
  expiryMinutes: number;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character] ?? character);
}

function actionEmail(
  kind: "verify" | "reset",
  input: EmailActionInput
): BrandedEmail {
  const name = escapeHtml(input.recipientName?.trim() || "there");
  const url = escapeHtml(input.actionUrl);
  const minutes = Math.max(1, Math.floor(input.expiryMinutes));
  const isVerify = kind === "verify";
  const subject = isVerify
    ? "Confirm your email to activate RouterGuard"
    : "Secure your RouterGuard account — password reset";
  const heading = isVerify ? "Verify your email address" : "Reset your password";
  const intro = isVerify
    ? "One final step before you enter your network security workspace. Confirm this email address to activate your RouterGuard account."
    : "We received a request to reset the password for your RouterGuard account. Use the secure button below to choose a new password.";
  const button = isVerify ? "Verify email address" : "Create a new password";
  const reason = isVerify
    ? "If you did not create a RouterGuard account, you can safely ignore this message."
    : "If you did not request a password reset, no action is needed. Your current password remains unchanged.";
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:32px 12px;background:#071426;font-family:Arial,Helvetica,sans-serif;color:#e8f1fb">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td align="center">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background:#0d1c31;border:1px solid #203b5b;border-radius:18px;overflow:hidden">
<tr><td style="padding:28px 32px;background:linear-gradient(120deg,#092c57,#064d68 58%,#087c75)">
<table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr>
<td style="vertical-align:middle;padding-right:14px"><img src="cid:routerguard-logo" width="76" height="76" alt="RouterGuard" style="display:block;width:76px;height:76px;object-fit:contain;border:0"></td>
<td style="vertical-align:middle"><div style="font-size:23px;line-height:1.2;font-weight:700;letter-spacing:.2px;color:#fff">RouterGuard</div><div style="font-size:10px;letter-spacing:2.4px;color:#b7f4e7;margin-top:6px">SMART NETWORK SECURITY</div></td>
</tr></table></td></tr>
<tr><td style="padding:36px 34px 18px"><div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#57dfc1;font-weight:700">ACCOUNT SECURITY</div>
<h1 style="font-size:27px;line-height:1.25;color:#f3f8ff;margin:12px 0 16px">${heading}</h1>
<p style="font-size:15px;line-height:1.75;color:#c3d2e5;margin:0 0 12px">Hello ${name},</p>
<p style="font-size:15px;line-height:1.75;color:#aebfd4;margin:0 0 26px">${intro}</p>
<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 24px"><tr><td bgcolor="#087f86" style="border-radius:9px"><a href="${url}" style="display:inline-block;padding:15px 24px;color:#fff;text-decoration:none;font-size:14px;font-weight:700;border-radius:9px">${button} &nbsp; →</a></td></tr></table>
<p style="font-size:12px;line-height:1.7;color:#8fa6c0;margin:0 0 8px">For your protection, this secure link expires in <strong style="color:#d8e8f7">${minutes} minutes</strong> and can only be used for this request.</p>
<p style="font-size:12px;line-height:1.7;color:#8298b2;margin:18px 0 0">${reason}</p>
</td></tr>
<tr><td style="padding:22px 34px 28px;border-top:1px solid #1e3550"><p style="font-size:11px;line-height:1.7;color:#7f96b0;margin:0">RouterGuard · Privacy-first network visibility and router security</p><p style="font-size:10px;line-height:1.7;color:#617b98;margin:8px 0 0">This is an automated account-security message. Never share your password or verification link with anyone.</p></td></tr>
</table><p style="font-size:10px;color:#5f7895;margin:18px 0 0">© RouterGuard · Secure your network. Protect your privacy.</p>
</td></tr></table></body></html>`;
  const text = `RouterGuard — ${heading}

Hello ${input.recipientName?.trim() || "there"},

${intro}

${button}: ${input.actionUrl}

This secure link expires in ${minutes} minutes.

${reason}

RouterGuard · Privacy-first network visibility and router security
Never share your password or verification link with anyone.`;
  return { subject, html, text, inlineLogoContentId: "routerguard-logo" };
}

export function createVerificationEmail(input: EmailActionInput): BrandedEmail {
  return actionEmail("verify", input);
}

export function createPasswordResetEmail(input: EmailActionInput): BrandedEmail {
  return actionEmail("reset", input);
}
