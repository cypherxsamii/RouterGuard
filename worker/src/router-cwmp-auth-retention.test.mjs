import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const worker = await readFile(new URL("./index.ts", import.meta.url), "utf8");
const route = worker.split('if(url.pathname==="/api/router/cwmp/acs")')[1]?.split("const auth = createAuth")[0]
  ?? worker.split('if (url.pathname === "/api/router/cwmp/acs")')[1]?.split("const auth = createAuth")[0]
  ?? "";

test("CWMP authentication throttling prunes old hashed-IP buckets", () => {
  assert.ok(route.includes("INSERT INTO router_cwmp_auth_attempts"));
  assert.ok(route.includes("DELETE FROM router_cwmp_auth_attempts WHERE window_bucket<?"));
  assert.ok(route.includes(".bind(bucket-2).run()"));
});

test("CWMP auth-attempt cleanup never stores raw client IPs", () => {
  assert.ok(route.includes('crypto.subtle.digest("SHA-256"'));
  assert.ok(route.includes("ip_hash"));
  assert.equal(route.includes("INSERT INTO router_cwmp_auth_attempts (ip_hash,window_bucket,attempts,created_at) VALUES (?,?,1,?)"), true);
  assert.equal(route.includes("INSERT INTO router_cwmp_auth_attempts (ip,") , false);
});
