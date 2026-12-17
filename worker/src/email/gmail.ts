import { createPasswordResetEmail, createVerificationEmail } from "./templates";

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

function base64Bytes(bytes: Uint8Array): string {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

function safeHeader(value: string): string {
  return value.replace(/[\r\n]/g, "").trim();
}

function wrapBase64(value: string): string {
  return value.match(/.{1,76}/g)?.join("\r\n") ?? "";
}

async function readImageLimited(response: Response): Promise<Uint8Array> {
  const maxBytes = 256 * 1024;
  const declaredLength = Number(response.headers.get("content-length") || 0);
  if (declaredLength > maxBytes) throw new Error("RouterGuard email logo exceeds the size limit.");
  if (!response.body) throw new Error("RouterGuard email logo response is empty.");

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error("RouterGuard email logo exceeds the size limit.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const result = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}

async function getAccessToken(env: GmailEnv): Promise<string> {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      refresh_token: env.GOOGLE_REFRESH_TOKEN,
      grant_type: "refresh_token"
    })
  });
  const data = await response.json() as { access_token?: string; error?: string };
  if (!response.ok || !data.access_token) {
    throw new Error(`Gmail OAuth token refresh failed: ${data.error || response.status}`);
  }
  return data.access_token;
}

async function buildMime(
  env: GmailEnv,
  to: string,
  subject: string,
  html: string,
  text: string
): Promise<string> {
  const boundary = `rg_${crypto.randomUUID().replace(/-/g, "")}`;
  const relatedBoundary = `rg_related_${crypto.randomUUID().replace(/-/g, "")}`;
  const logoUrl = new URL(env.ROUTERGUARD_LOGO_URL);
  if (logoUrl.protocol !== "https:" || logoUrl.hostname !== "routerguard.pages.dev" || logoUrl.port || logoUrl.username || logoUrl.password) {
    throw new Error("RouterGuard email logo must use the official HTTPS Pages asset URL.");
  }
  const logoResponse = await fetch(logoUrl.toString(), { signal: AbortSignal.timeout(8000) });
  if (!logoResponse.ok) throw new Error("Could not load the official RouterGuard email logo.");
  const logoType = (logoResponse.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (!["image/png", "image/jpeg", "image/webp", "image/gif"].includes(logoType)) {
    throw new Error("RouterGuard logo must be a supported raster image.");
  }
  const logo = base64Bytes(await readImageLimited(logoResponse));
  const message = [
    `From: RouterGuard <${safeHeader(env.ROUTERGUARD_FROM_EMAIL)}>`,
    `To: ${safeHeader(to)}`,
    `Subject: ${safeHeader(subject)}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/related; boundary="${relatedBoundary}"`,
    "",
    `--${relatedBoundary}`,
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
    wrapBase64(btoa(unescape(encodeURIComponent(html)))),
    `--${boundary}--`,
    `--${relatedBoundary}`,
    `Content-Type: ${logoType}; name="routerguard-logo"`,
    "Content-Transfer-Encoding: base64",
    'Content-ID: <routerguard-logo>',
    'Content-Disposition: inline; filename="routerguard-logo"',
    "",
    wrapBase64(logo),
    `--${relatedBoundary}--`,
    ""
  ].join("\r\n");
  return base64Url(message);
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
    body: JSON.stringify({ raw })
  });
  if (!response.ok) {
    throw new Error(`Gmail API send failed with HTTP ${response.status}.`);
  }
}
