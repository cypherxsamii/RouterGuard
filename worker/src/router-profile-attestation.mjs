const encoder = new TextEncoder();
function toBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function fromBase64Url(value) {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error("invalid_token");
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}
async function signingKey(secret) {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
export async function issueRouterProfileAttestation(claims, secret, now = Date.now()) {
  if (typeof secret !== "string" || secret.length < 32) throw new Error("invalid_signing_secret");
  const payload = { ...claims, iat: Math.floor(now / 1000), exp: Math.floor(now / 1000) + 900, v: 1 };
  const encoded = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const key = await signingKey(secret);
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(encoded)));
  return encoded + "." + toBase64Url(signature);
}
export async function verifyRouterProfileAttestation(token, secret, expected, now = Date.now()) {
  try {
    if (typeof token !== "string" || token.length > 2048) return { valid: false };
    const parts = token.split(".");
    if (parts.length !== 2) return { valid: false };
    const key = await signingKey(secret);
    const signature = fromBase64Url(parts[1]);
    const verified = await crypto.subtle.verify("HMAC", key, signature, encoder.encode(parts[0]));
    if (!verified) return { valid: false };
    const claims = JSON.parse(new TextDecoder().decode(fromBase64Url(parts[0])));
    const nowSeconds = Math.floor(now / 1000);
    if (claims?.v !== 1 || !Number.isInteger(claims.exp) || claims.exp <= nowSeconds || claims.iat > nowSeconds + 30) return { valid: false };
    for (const field of ["uid", "pid", "gateway", "integrationId"]) {
      if (claims[field] !== expected[field]) return { valid: false };
    }
    return { valid: true, claims };
  } catch {
    return { valid: false };
  }
}
