import test from "node:test";
import assert from "node:assert/strict";
import { parseBasicAuthorization } from "./router-cwmp.mjs";

const validUsername = "rgcwmp_" + "a".repeat(24);
const validPassword = "p".repeat(40);
const basic = (value) => "Basic " + btoa(value);

test("rejects Basic credentials without a username-password separator", () => {
  assert.equal(parseBasicAuthorization(basic(validUsername)), null);
  assert.equal(parseBasicAuthorization(basic(":password")), null);
});

test("rejects usernames outside the CWMP enrollment format and length bounds", () => {
  assert.equal(parseBasicAuthorization(basic("rgcwmp_short:" + validPassword)), null);
  assert.equal(parseBasicAuthorization(basic("other_" + "a".repeat(24) + ":" + validPassword)), null);
  assert.equal(parseBasicAuthorization(basic("rgcwmp_" + "a".repeat(81) + ":" + validPassword)), null);
});

test("rejects passwords outside the accepted length bounds", () => {
  assert.equal(parseBasicAuthorization(basic(validUsername + ":" + "p".repeat(31))), null);
  assert.equal(parseBasicAuthorization(basic(validUsername + ":" + "p".repeat(129))), null);
  assert.equal(parseBasicAuthorization(basic(validUsername + ":")), null);
});

test("rejects invalid UTF-8 in decoded Basic credentials", () => {
  const invalidUtf8 = String.fromCharCode(0xff, 0xfe, 0xfd);
  assert.equal(parseBasicAuthorization("Basic " + btoa(invalidUtf8)), null);
});

test("accepts valid credentials while preserving colons inside the password", () => {
  const password = validPassword + ":extra";
  assert.deepEqual(parseBasicAuthorization(basic(validUsername + ":" + password)), {
    username: validUsername,
    password
  });
});
