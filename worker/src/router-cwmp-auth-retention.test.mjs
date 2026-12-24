import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const worker = await readFile(new URL("./index.ts", import.meta.url), "utf8");
const config = await readFile(new URL("../wrangler.toml", import.meta.url), "utf8");
const scheduled = worker.split("async scheduled(")[1]?.split("\n  },")[0] ?? "";

test("scheduled daily maintenance prunes CWMP authentication counters older than one day", () => {
  assert.match(config, /crons\s*=\s*\["0 9 \* \* \*"\]/);
  assert.ok(scheduled.includes("DELETE FROM router_cwmp_auth_attempts WHERE window_bucket<?"));
  assert.ok(scheduled.includes("Date.now()-86400000"));
  assert.ok(scheduled.includes("600000"));
});

test("CWMP authentication counters store only hashed source IPs", () => {
  assert.ok(worker.includes('crypto.subtle.digest("SHA-256"'));
  assert.ok(worker.includes("INSERT INTO router_cwmp_auth_attempts (ip_hash,window_bucket,attempts,created_at)"));
  assert.equal(worker.includes("INSERT INTO router_cwmp_auth_attempts (ip,"), false);
});
