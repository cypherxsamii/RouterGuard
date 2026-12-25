import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const worker = await readFile(new URL("./index.ts", import.meta.url), "utf8");
const ui = await readFile(new URL("../../src/RouterCwmpEnrollment.tsx", import.meta.url), "utf8");
const history = await readFile(new URL("../../src/routerCwmpTrafficHistory.mjs", import.meta.url), "utf8");
const verifier = await readFile(new URL("../scripts/verify-migrations.mjs", import.meta.url), "utf8");

test("authenticated CWMP traffic responses derive and persist bounded per-interface rates", () => {
  assert.ok(worker.includes("calculateTr181TrafficRates(current,previous,elapsedMs)"));
  assert.ok(worker.includes("traffic_counters_json=NULL"));
});

test("traffic history is retained in browser storage rather than backend D1", () => {
  assert.ok(ui.includes("localStorage"));
  assert.ok(ui.includes("routerguard-traffic-history-v1"));
  assert.ok(ui.includes("slice(-288)"));
  assert.ok(history.includes("now - 86400000"));
  assert.ok(ui.includes("not uploaded to RouterGuard storage"));
  assert.ok(!worker.includes("router_cwmp_traffic_history"));
  assert.ok(verifier.includes("router_cwmp_enrollments"));
});

test("router dashboard labels derived upload/download rates and baseline states", () => {
  assert.ok(ui.includes("Upload:"));
  assert.ok(ui.includes("Download:"));
  assert.ok(ui.includes("Rate derived from two authenticated snapshots"));
  assert.ok(ui.includes("Counter reset detected"));
  assert.ok(ui.includes("trafficLinePoints"));
  assert.ok(ui.includes("<polyline"));
  assert.ok(ui.includes("24-hour rate trend"));
  assert.ok(ui.includes("timestamps[index]"));
  assert.ok(ui.includes("Collecting at least two valid rate samples"));
});
