const encoder = new TextEncoder();
const PROFILE_FIELDS = ["uid", "pid", "gateway", "integrationId"];
function isPlainRecord(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}
function validPrivateGateway(value) {
  if (typeof value !== "string" || value.length === 0 || value !== value.trim()) return false;
  const parts = value.split(".");
  if (parts.length === 4 && parts.every((part) => /^(0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255)) {
    const [a, b] = parts.map(Number);
    return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  }
  if (!value.includes(":") || value.includes("%") || !/^[0-9a-f:]+$/i.test(value)) return false;
  try {
    const hostname = new URL("http://[" + value + "]/").hostname.toLowerCase();
    const address = hostname.startsWith("[") && hostname.endsWith("]") ? hostname.slice(1, -1) : "";
    return address.startsWith("fc") || address.startsWith("fd");
  } catch {
    return false;
  }
}
function hasExactOwnDataFields(value, fields) {
  try {
    if (!isPlainRecord(value)) return false;
    const keys = Reflect.ownKeys(value);
    if (keys.length !== fields.length || keys.some((key) => typeof key !== "string" || !fields.includes(key))) return false;
    return fields.every((field) => {
      const descriptor = Object.getOwnPropertyDescriptor(value, field);
      return Boolean(descriptor && descriptor.enumerable && Object.hasOwn(descriptor, "value"));
    });
  } catch {
    return false;
  }
}
function validProfileClaims(value) {
  if (!hasExactOwnDataFields(value, PROFILE_FIELDS)) return false;
  try {
    const uid = Object.getOwnPropertyDescriptor(value, "uid").value;
    const pid = Object.getOwnPropertyDescriptor(value, "pid").value;
    const gateway = Object.getOwnPropertyDescriptor(value, "gateway").value;
    const integrationId = Object.getOwnPropertyDescriptor(value, "integrationId").value;
    return typeof uid === "string" && uid.length >= 1 && uid.length <= 128 &&
      typeof pid === "string" && /^[a-zA-Z0-9_-]{8,100}$/.test(pid) &&
      validPrivateGateway(gateway) &&
      typeof integrationId === "string" && /^[a-z0-9-]{3,80}$/.test(integrationId);
  } catch {
    return false;
  }
}
function toBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function fromBase64Url(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]+$/.test(value)) throw new Error("invalid_token");
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}
async function signingKey(secret) {
  if (typeof secret !== "string" || secret.length < 32) throw new Error("invalid_signing_secret");
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
export async function issueRouterProfileAttestation(claims, secret, now = Date.now()) {
  if (!validProfileClaims(claims) || !Number.isFinite(now)) throw new Error("invalid_profile_claims");
  const issuedAt = Math.floor(now / 1000);
  const payload = { ...claims, iat: issuedAt, exp: issuedAt + 900, v: 1 };
  const encoded = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const key = await signingKey(secret);
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(encoded)));
  return encoded + "." + toBase64Url(signature);
}
export async function verifyRouterProfileAttestation(token, secret, expected, now = Date.now()) {
  try {
    if (typeof token !== "string" || token.length > 2048 || !validProfileClaims(expected) || !Number.isFinite(now)) return { valid: false };
    const parts = token.split(".");
    if (parts.length !== 2) return { valid: false };
    const key = await signingKey(secret);
    const signature = fromBase64Url(parts[1]);
    const verified = await crypto.subtle.verify("HMAC", key, signature, encoder.encode(parts[0]));
    if (!verified) return { valid: false };
    const claims = JSON.parse(new TextDecoder().decode(fromBase64Url(parts[0])));
    const payloadFields = [...PROFILE_FIELDS, "iat", "exp", "v"];
    if (!hasExactOwnDataFields(claims, payloadFields) ||
        !validProfileClaims(Object.fromEntries(PROFILE_FIELDS.map((field) => [field, claims[field]])))) return { valid: false };
    const nowSeconds = Math.floor(now / 1000);
    if (claims.v !== 1 || !Number.isInteger(claims.iat) || !Number.isInteger(claims.exp) ||
        claims.exp <= nowSeconds || claims.iat > nowSeconds + 30 ||
        claims.exp <= claims.iat || claims.exp - claims.iat > 900) return { valid: false };
    for (const field of PROFILE_FIELDS) {
      if (claims[field] !== expected[field]) return { valid: false };
    }
    return { valid: true, claims };
  } catch {
    return { valid: false };
  }
}
