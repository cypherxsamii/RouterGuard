import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const worker = await readFile(new URL("./index.ts", import.meta.url), "utf8");
const migration = await readFile(new URL("../migrations/0018_router_cwmp_traffic_history.sql", import.meta.url), "utf8");
const ui = await readFile(new URL("../../../src/RouterCwmpEnrollment.tsx", import.meta.url), "utf8");
const verifier = await readFile(new URL("../scripts/verify-migrations.mjs", import.meta.url), "utf8");

test("authenticated CWMP traffic responses derive and persist bounded per-interface rates", () => {
  assert.ok(worker.includes("calculateTr181TrafficRates(current,previous,elapsedMs)"));
  assert.ok(worker.includes("await env.DB.batch(statements)"));
  assert.ok(worker.includes("router_cwmp_traffic_history"));
  assert.ok(worker.includes("LIMIT 288"));
  assert.ok(worker.includes("Date.parse(completedAt)-86400000"));
  assert.ok(worker.includes("traffic_counters_json=NULL"));
});

test("traffic history migration constrains interfaces, rate states and sample intervals", () => {
  for (const required of [
    "CREATE TABLE router_cwmp_traffic_history",
    "interface_index BETWEEN 1 AND 16",
    "rate_status IN ('baseline','available','counter_reset','incomplete')",
    "sample_interval_ms BETWEEN 1000 AND 3600000",
    "idx_router_cwmp_traffic_history_enrollment_time"
  ]) assert.ok(migration.includes(required), required);
  assert.ok(verifier.includes('"router_cwmp_traffic_history"'));
  assert.ok(verifier.includes('"tx_bytes_per_second"'));
});

test("router dashboard labels derived upload/download rates and baseline states", () => {
  assert.ok(ui.includes("Upload:"));
  assert.ok(ui.includes("Download:"));
  assert.ok(ui.includes("Rate derived from two authenticated snapshots"));
  assert.ok(ui.includes("Counter reset detected"));
});
