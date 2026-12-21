import test from "node:test";
import assert from "node:assert/strict";
import { generateCwmpSecret, hashCwmpSecret, verifyCwmpSecret } from "./router-cwmp.mjs";

test("generated CWMP secrets use the expected high-entropy URL-safe format", () => {
  const secret = generateCwmpSecret();
  assert.match(secret, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(secret, generateCwmpSecret());
});

test("CWMP secret hashes verify only the matching secret", async () => {
  const secret = generateCwmpSecret();
  const hash = await hashCwmpSecret(secret);
  assert.match(hash, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(await verifyCwmpSecret(secret, hash), true);
  assert.equal(await verifyCwmpSecret(generateCwmpSecret(), hash), false);
});

test("CWMP secret hashing rejects values outside the accepted length range", async () => {
  await assert.rejects(() => hashCwmpSecret("short"), /invalid_cwmp_secret/);
  await assert.rejects(() => hashCwmpSecret("x".repeat(129)), /invalid_cwmp_secret/);
  await assert.rejects(() => hashCwmpSecret(null), /invalid_cwmp_secret/);
});

test("CWMP secret verification safely rejects malformed hashes and secrets", async () => {
  assert.equal(await verifyCwmpSecret("x".repeat(40), "not-a-hash"), false);
  assert.equal(await verifyCwmpSecret("short", "A".repeat(43)), false);
});
